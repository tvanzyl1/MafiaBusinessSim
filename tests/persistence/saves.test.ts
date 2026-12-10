import { describe, expect, it } from "vitest";
import { createInitialState, execute, validateState } from "../../src/engine";
import {
  commitProfile,
  exportProfile,
  findRecoveryBackup,
  loadProfile,
  prepareImport,
  recoverProfileFromBackup,
} from "../../src/persistence/profiles";
import {
  createEnvelope,
  decodeSave,
  type SaveEnvelope,
} from "../../src/persistence/save";
import {
  backupKey,
  primaryKey,
  WebLocksCoordinator,
  type StoragePort,
  type WriterCoordinator,
} from "../../src/persistence/storage";

class MemoryStorage implements StoragePort {
  readonly values = new Map<string, string>();
  failOnKey: string | null = null;
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.failOnKey === key) throw new Error("Quota exceeded");
    this.values.set(key, value);
  }
  removeItem(key: string): void {
    this.values.delete(key);
  }
  keys(): string[] {
    return [...this.values.keys()];
  }
}

class ImmediateWriter implements WriterCoordinator {
  async withExclusiveLock<T>(
    _name: string,
    action: () => Promise<T>,
  ): Promise<T> {
    return action();
  }
}

class TestLockManager {
  private locked = false;
  async request(
    name: string,
    _options: unknown,
    callback: (lock: object | null) => Promise<unknown>,
  ) {
    if (this.locked) return callback(null);
    this.locked = true;
    try {
      return await callback({ name });
    } finally {
      this.locked = false;
    }
  }
}

function envelope(
  profileId = "slot-a",
  revision = 0,
  wallMs = 10_000,
): SaveEnvelope {
  const gameState = createInitialState({
    seed: 17,
    startingCashCents: 5_000,
    playerName: "Test Profile",
  });
  if (!gameState.ok) throw new Error(gameState.error.message);
  return createEnvelope({
    profileId,
    profileName: "Test Profile",
    wallNowMs: wallMs,
    difficulty: "standard",
    clock: {
      lastCreditedWallMs: wallMs,
      remainderMs: 2_000,
      gameMinuteMs: 5_000,
    },
    gameState: { ...gameState.value, revision },
  });
}

function preM10State(
  state: SaveEnvelope["gameState"],
): Record<string, unknown> {
  const legacy = JSON.parse(JSON.stringify(state)) as Record<string, unknown>;
  const journal = legacy.journal as Array<{
    cause?: string;
    postings: Array<{ accountId: string; deltaCents: number }>;
  }>;
  for (const transaction of journal.filter(
    (entry) => entry.cause === "rival_capitalization",
  )) {
    for (const posting of transaction.postings) {
      const account = (
        legacy.accounts as Record<string, { balanceCents: number }>
      )[posting.accountId];
      if (account) account.balanceCents -= posting.deltaCents;
    }
  }
  legacy.journal = journal.filter(
    (entry) => entry.cause !== "rival_capitalization",
  );
  legacy.appliedRequestIds = (legacy.appliedRequestIds as string[]).filter(
    (requestId) => requestId !== "system.rival-capitalization",
  );
  return legacy;
}

function preM10Envelope(source: SaveEnvelope): Record<string, unknown> {
  return {
    ...JSON.parse(JSON.stringify(source)),
    gameState: preM10State(source.gameState),
  };
}

describe("local save envelope and profile storage", () => {
  it("round-trips a versioned envelope as safe data", () => {
    const source = envelope();
    const result = decodeSave(exportProfile(source));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toEqual(source);
  });

  it("migrates schema 14 business names without changing business or employee state", () => {
    const created = createInitialState({
      seed: 1523,
      startingCashCents: 5_000_000,
      playerName: "Migration Owner",
    });
    if (!created.ok) throw new Error(created.error.message);
    const leased = execute(created.value, {
      type: "leaseProperty",
      propertyId: "property.southside-market-stall",
      requestId: "migration:lease",
    });
    if (!leased.ok) throw new Error(leased.error.message);
    const established = execute(leased.value, {
      type: "establishBusiness",
      propertyId: "property.southside-market-stall",
      definitionId: "business.trading-stall",
      requestId: "migration:establish",
    });
    if (!established.ok) throw new Error(established.error.message);
    const businessId =
      established.value.businessState.businesses[0]!.businessId;
    const recruited = execute(established.value, {
      type: "recruitEmployee",
      definitionId: "employee.maria-ortiz",
      requestId: "migration:recruit",
    });
    if (!recruited.ok) throw new Error(recruited.error.message);
    const employeeId = recruited.value.workforceState.employees[0]!.employeeId;
    const assigned = execute(recruited.value, {
      type: "assignEmployee",
      employeeId,
      businessId,
      requestId: "migration:assign",
    });
    if (!assigned.ok) throw new Error(assigned.error.message);
    const current = createEnvelope({
      profileId: "m22-profile",
      profileName: "Migration Owner",
      wallNowMs: 10_000,
      difficulty: "standard",
      clock: {
        lastCreditedWallMs: 10_000,
        remainderMs: 0,
        gameMinuteMs: 5_000,
      },
      gameState: assigned.value,
    });
    const legacy = JSON.parse(JSON.stringify(current)) as {
      schemaVersion: number;
      contentVersion: string;
      gameState: {
        stateVersion: number;
        businessState: { businesses: Array<Record<string, unknown>> };
      };
    };
    legacy.schemaVersion = 14;
    legacy.contentVersion = "14";
    legacy.gameState.stateVersion = 14;
    for (const business of legacy.gameState.businessState.businesses)
      delete business.name;
    const migrated = decodeSave(JSON.stringify(legacy));
    expect(migrated).toMatchObject({
      ok: true,
      migrated: true,
      value: {
        schemaVersion: 15,
        contentVersion: "15",
        gameState: { stateVersion: 15 },
      },
    });
    if (!migrated.ok) return;
    expect(migrated.value.gameState.businessState.businesses[0]?.name).toBe(
      "Trading Stall · Southside Market Stall",
    );
    expect(
      migrated.value.gameState.businessState.businesses[0]?.businessId,
    ).toBe(businessId);
    expect(migrated.value.gameState.workforceState.employees).toEqual(
      assigned.value.workforceState.employees,
    );
    expect(
      migrated.value.gameState.workforceState.employees[0]?.assignedBusinessId,
    ).toBe(businessId);
    expect(validateState(migrated.value.gameState).ok).toBe(true);
  });

  it("migrates a v0 internal fixture and rejects future or malformed data", () => {
    const source = envelope();
    const legacyState = preM10State(source.gameState);
    legacyState.stateVersion = 1;
    delete legacyState.personal;
    delete legacyState.realEstate;
    legacyState.scheduledTasks = [];
    const legacyAccounts = legacyState.accounts as Record<string, unknown>;
    for (const id of [
      "account.player.arrears",
      "account.expense.rent",
      "account.expense.living",
      "account.asset.vehicles",
      "account.asset.properties",
      "account.asset.lease_deposits",
      "account.player.property_arrears",
      "account.expense.property_rent",
      "account.expense.property_sale_loss",
    ])
      delete legacyAccounts[id];
    const v0 = {
      ...source,
      schemaVersion: 0,
      gameState: legacyState,
    } as Record<string, unknown>;
    delete v0.contentVersion;
    delete v0.buildId;
    const migrated = decodeSave(JSON.stringify(v0));
    expect(migrated).toMatchObject({
      ok: true,
      migrated: true,
      value: { schemaVersion: 15, contentVersion: "15", buildId: "pre-m00" },
    });
    expect(
      decodeSave(JSON.stringify({ ...source, schemaVersion: 99 })),
    ).toMatchObject({ ok: false });
    expect(decodeSave("{bad json")).toMatchObject({ ok: false });
    expect(
      decodeSave(
        JSON.stringify({
          ...source,
          extra: { constructor: { polluted: true } },
        }),
      ),
    ).toMatchObject({ ok: false });
    expect(decodeSave("{}", 1)).toMatchObject({ ok: false });
  });

  it("migrates an M03 v1 save through personal systems and city content without changing cash", () => {
    const source = envelope("legacy-profile", 3);
    const oldState = preM10State(source.gameState);
    oldState.stateVersion = 1;
    delete oldState.personal;
    delete oldState.realEstate;
    oldState.scheduledTasks = [];
    const oldAccounts = oldState.accounts as Record<string, unknown>;
    delete oldAccounts["account.player.arrears"];
    delete oldAccounts["account.expense.rent"];
    delete oldAccounts["account.expense.living"];
    delete oldAccounts["account.asset.vehicles"];
    delete oldAccounts["account.asset.properties"];
    delete oldAccounts["account.asset.lease_deposits"];
    delete oldAccounts["account.player.property_arrears"];
    delete oldAccounts["account.expense.property_rent"];
    delete oldAccounts["account.expense.property_sale_loss"];
    const legacy = {
      ...source,
      schemaVersion: 1,
      contentVersion: "1",
      gameState: oldState,
    };

    const migrated = decodeSave(JSON.stringify(legacy));
    expect(migrated).toMatchObject({ ok: true, migrated: true });
    if (!migrated.ok) return;
    expect(migrated.value.schemaVersion).toBe(15);
    expect(
      migrated.value.gameState.accounts["account.player.cash"]?.balanceCents,
    ).toBe(source.gameState.accounts["account.player.cash"]?.balanceCents);
    expect(migrated.value.gameState.personal.playerName).toBe("Test Profile");
    expect(
      migrated.value.gameState.personal.contacts.map((contact) => contact.id),
    ).toEqual(["contact.eddie-mechanic"]);
    expect(migrated.value.gameState.stateVersion).toBe(15);
    expect(
      migrated.value.gameState.organizationState.organizations,
    ).toHaveLength(4);
    expect(migrated.value.gameState.personal.streetReputation).toBe(0);
    expect(migrated.value.gameState.realEstate.properties).toHaveLength(27);
    expect(migrated.value.gameState.scheduledTasks).toHaveLength(10);
  });

  it("migrates an M04 schema 2 save and preserves cash and personal progress", () => {
    const source = envelope("m04-profile", 4);
    const oldState = preM10State(source.gameState);
    oldState.stateVersion = 2;
    delete oldState.realEstate;
    oldState.scheduledTasks = (
      oldState.scheduledTasks as Array<{ kind: string }>
    ).filter((task) => task.kind !== "property_rent");
    const oldAccounts = oldState.accounts as Record<string, unknown>;
    for (const id of [
      "account.asset.properties",
      "account.asset.lease_deposits",
      "account.player.property_arrears",
      "account.expense.property_rent",
      "account.expense.property_sale_loss",
    ])
      delete oldAccounts[id];
    const legacy = {
      ...source,
      schemaVersion: 2,
      contentVersion: "2",
      gameState: oldState,
    };

    const migrated = decodeSave(JSON.stringify(legacy));
    expect(migrated).toMatchObject({ ok: true, migrated: true });
    if (!migrated.ok) return;
    expect(migrated.value.schemaVersion).toBe(15);
    expect(migrated.value.gameState.personal.playerName).toBe("Test Profile");
    expect(
      migrated.value.gameState.accounts["account.player.cash"]?.balanceCents,
    ).toBe(source.gameState.accounts["account.player.cash"]?.balanceCents);
  });

  it("migrates an M05 schema 3 save through M06-M08 into M09", () => {
    const source = envelope("m05-profile", 4);
    const oldState = preM10State(source.gameState);
    oldState.stateVersion = 3;
    delete oldState.businessState;
    oldState.scheduledTasks = (
      oldState.scheduledTasks as Array<{ kind: string }>
    ).filter((task) => task.kind !== "business_hour");
    const oldAccounts = oldState.accounts as Record<string, unknown>;
    for (const id of [
      "account.asset.business_equipment",
      "account.asset.business_inventory",
      "account.expense.business_revenue",
      "account.expense.business_cogs",
      "account.expense.business_operating",
      "account.expense.business_closure",
      "account.player.business_arrears",
    ])
      delete oldAccounts[id];
    const legacy = {
      ...source,
      schemaVersion: 3,
      contentVersion: "3",
      gameState: oldState,
    };

    const migrated = decodeSave(JSON.stringify(legacy));
    expect(migrated).toMatchObject({ ok: true, migrated: true });
    if (!migrated.ok) return;
    expect(migrated.value.schemaVersion).toBe(15);
    expect(migrated.value.gameState.stateVersion).toBe(15);
    expect(migrated.value.gameState.businessState.businesses).toEqual([]);
    expect(
      migrated.value.gameState.accounts["account.player.cash"]?.balanceCents,
    ).toBe(source.gameState.accounts["account.player.cash"]?.balanceCents);
  });

  it("migrates an M06 schema 4 save through M07-M08 without changing cash", () => {
    const source = envelope("m06-profile", 123);
    const old = preM10Envelope(source);
    old.schemaVersion = 4;
    old.contentVersion = "4";
    const game = old.gameState as Record<string, unknown>;
    game.stateVersion = 4;
    delete game.workforceState;
    const accounts = game.accounts as Record<string, unknown>;
    for (const id of [
      "account.player.payroll_arrears",
      "account.expense.payroll",
      "account.expense.external_delivery",
      "account.expense.supply_loss",
      "account.expense.vehicle_maintenance",
    ])
      delete accounts[id];
    const migrated = decodeSave(JSON.stringify(old));
    expect(migrated).toMatchObject({ ok: true, migrated: true });
    if (!migrated.ok) return;
    expect(migrated.value.schemaVersion).toBe(15);
    expect(migrated.value.gameState.stateVersion).toBe(15);
    expect(migrated.value.gameState.workforceState.employees).toEqual([]);
    expect(
      migrated.value.gameState.accounts["account.player.cash"]?.balanceCents,
    ).toBe(source.gameState.accounts["account.player.cash"]?.balanceCents);
  });

  it("migrates an M07 schema 5 save and installs event, heat and organization state", () => {
    const source = envelope("m07-profile", 777);
    const old = preM10Envelope(source);
    old.schemaVersion = 5;
    old.contentVersion = "5";
    const game = old.gameState as Record<string, unknown>;
    game.stateVersion = 5;
    delete game.eventSystem;
    game.scheduledTasks = (
      game.scheduledTasks as Array<{ kind: string }>
    ).filter(
      (task) =>
        ![
          "event_check",
          "event_deadline",
          "heat_recovery",
          "police_closure_end",
        ].includes(task.kind),
    );
    delete (game.accounts as Record<string, unknown>)[
      "account.expense.event_resolution"
    ];
    const migrated = decodeSave(JSON.stringify(old));
    expect(migrated).toMatchObject({ ok: true, migrated: true });
    if (!migrated.ok) return;
    expect(migrated.value.schemaVersion).toBe(15);
    expect(migrated.value.gameState.stateVersion).toBe(15);
    expect(migrated.value.gameState.eventSystem.events).toEqual([]);
    expect(
      migrated.value.gameState.scheduledTasks.filter(
        (task) => task.kind === "event_check",
      ),
    ).toHaveLength(1);
    expect(
      migrated.value.gameState.scheduledTasks.filter(
        (task) => task.kind === "heat_recovery",
      ),
    ).toHaveLength(1);
    expect(
      migrated.value.gameState.accounts["account.player.cash"]?.balanceCents,
    ).toBe(source.gameState.accounts["account.player.cash"]?.balanceCents);
  });

  it("migrates an M08 schema 6 save without changing cash or event state", () => {
    const source = envelope("m08-profile", 812);
    const old = preM10Envelope(source);
    old.schemaVersion = 6;
    old.contentVersion = "6";
    const game = old.gameState as Record<string, unknown>;
    game.stateVersion = 6;
    delete game.organizationState;
    delete (game.personal as Record<string, unknown>).streetReputation;
    for (const key of Object.keys(game.accounts as Record<string, unknown>)) {
      if (key.startsWith("account.organization."))
        delete (game.accounts as Record<string, unknown>)[key];
    }
    const migrated = decodeSave(JSON.stringify(old));
    expect(migrated).toMatchObject({ ok: true, migrated: true });
    if (!migrated.ok) return;
    expect(migrated.value.schemaVersion).toBe(15);
    expect(migrated.value.gameState.stateVersion).toBe(15);
    expect(
      migrated.value.gameState.organizationState.organizations,
    ).toHaveLength(4);
    expect(migrated.value.gameState.eventSystem).toEqual(
      source.gameState.eventSystem,
    );
    expect(
      migrated.value.gameState.accounts["account.player.cash"]?.balanceCents,
    ).toBe(source.gameState.accounts["account.player.cash"]?.balanceCents);
  });

  it("migrates an M09 schema 7 save into the rival economy without changing progress", () => {
    const source = envelope("m09-profile", 991);
    const old = preM10Envelope(source);
    old.schemaVersion = 7;
    old.contentVersion = "7";
    const game = old.gameState as Record<string, unknown>;
    game.stateVersion = 7;
    delete game.rivalEconomyState;
    game.scheduledTasks = (
      game.scheduledTasks as Array<{ kind: string }>
    ).filter((task) => task.kind !== "rival_decision");
    const accounts = game.accounts as Record<string, unknown>;
    delete accounts["account.external.rival_capital"];
    for (const id of Object.keys(accounts)) {
      if (
        id.startsWith("account.organization.") &&
        (id.endsWith(".business_arrears") ||
          id.endsWith(".business_equipment") ||
          id.endsWith(".business_inventory"))
      )
        delete accounts[id];
    }
    for (const id of Object.keys(accounts)) {
      if (id.startsWith("account.organization.") && id.endsWith(".treasury")) {
        const account = accounts[id] as { balanceCents: number };
        account.balanceCents = 0;
      }
    }
    game.journal = (
      game.journal as Array<{ cause?: string; requestId?: string }>
    ).filter((transaction) => transaction.cause !== "rival_capitalization");
    game.appliedRequestIds = (game.appliedRequestIds as string[]).filter(
      (requestId) => requestId !== "system.rival-capitalization",
    );

    const migrated = decodeSave(JSON.stringify(old));
    expect(migrated).toMatchObject({ ok: true, migrated: true });
    if (!migrated.ok) return;
    expect(migrated.value.schemaVersion).toBe(15);
    expect(migrated.value.gameState.stateVersion).toBe(15);
    expect(migrated.value.gameState.clockMinute).toBe(
      source.gameState.clockMinute,
    );
    expect(
      migrated.value.gameState.accounts["account.player.cash"]?.balanceCents,
    ).toBe(source.gameState.accounts["account.player.cash"]?.balanceCents);
    expect(migrated.value.gameState.rivalEconomyState.factions).toHaveLength(4);
    expect(
      migrated.value.gameState.scheduledTasks.filter(
        (task) => task.kind === "rival_decision",
      ),
    ).toHaveLength(1);
  });

  it("migrates an M11 schema 9 save and initializes manager and campaign state", () => {
    const source = envelope("m11-profile", 1);
    const legacyState = JSON.parse(JSON.stringify(source.gameState)) as Record<
      string,
      unknown
    >;
    legacyState.stateVersion = 9;
    delete legacyState.managementState;
    legacyState.scheduledTasks = (
      legacyState.scheduledTasks as Array<{ kind: string }>
    ).filter((task) => task.kind !== "management_review");
    const legacy = {
      ...source,
      schemaVersion: 9,
      contentVersion: "9",
      gameState: legacyState,
    };

    const migrated = decodeSave(JSON.stringify(legacy));
    expect(migrated).toMatchObject({ ok: true, migrated: true });
    if (!migrated.ok) return;
    expect(migrated.value.schemaVersion).toBe(15);
    expect(migrated.value.gameState.stateVersion).toBe(15);
    expect(migrated.value.gameState.managementState.policies).toEqual([]);
    expect(migrated.value.gameState.campaignState.completions).toEqual([]);
    expect(
      migrated.value.gameState.scheduledTasks.filter(
        (task) => task.kind === "management_review",
      ),
    ).toHaveLength(1);
    expect(
      migrated.value.gameState.accounts["account.expense.business_maintenance"],
    ).toMatchObject({ balanceCents: 0 });
    expect(
      migrated.value.gameState.scheduledTasks.filter(
        (task) => task.kind === "campaign_review",
      ),
    ).toHaveLength(1);
  });

  it("migrates an M12 schema 10 save without discarding management policies", () => {
    const source = envelope("m12-profile", 1);
    const legacyState = JSON.parse(JSON.stringify(source.gameState)) as Record<
      string,
      unknown
    >;
    legacyState.stateVersion = 10;
    delete legacyState.campaignState;
    legacyState.scheduledTasks = (
      legacyState.scheduledTasks as Array<{ kind: string }>
    ).filter((task) => task.kind !== "campaign_review");
    const legacy = {
      ...source,
      schemaVersion: 10,
      contentVersion: "10",
      gameState: legacyState,
    };

    const migrated = decodeSave(JSON.stringify(legacy));
    expect(migrated).toMatchObject({ ok: true, migrated: true });
    if (!migrated.ok) return;
    expect(migrated.value.schemaVersion).toBe(15);
    expect(migrated.value.gameState.stateVersion).toBe(15);
    expect(migrated.value.gameState.managementState.policies).toEqual(
      source.gameState.managementState.policies,
    );
    expect(migrated.value.gameState.campaignState.completions).toEqual([]);
  });

  it("migrates an M13 schema 11 save with empty financing state and new supplier entries", () => {
    const source = envelope("m13-profile", 1);
    const legacyState = JSON.parse(JSON.stringify(source.gameState)) as Record<
      string,
      unknown
    >;
    const accounts = legacyState.accounts as Record<string, unknown>;
    delete accounts["account.player.loan_liability"];
    delete accounts["account.player.loan_arrears"];
    delete accounts["account.expense.loan_interest"];
    delete legacyState.loanState;
    legacyState.stateVersion = 11;
    const workforce = legacyState.workforceState as {
      supplierStock: Record<string, number>;
    };
    delete workforce.supplierStock["resource.vehicle-parts"];
    delete workforce.supplierStock["resource.beverages"];
    const rivals = legacyState.rivalEconomyState as {
      supplierPriceBps: Record<string, number>;
    };
    delete rivals.supplierPriceBps["resource.vehicle-parts"];
    delete rivals.supplierPriceBps["resource.beverages"];
    const legacy = {
      ...source,
      schemaVersion: 11,
      contentVersion: "11",
      gameState: legacyState,
    };

    const migrated = decodeSave(JSON.stringify(legacy));
    expect(migrated).toMatchObject({ ok: true, migrated: true });
    if (!migrated.ok) return;
    expect(migrated.value.schemaVersion).toBe(15);
    expect(migrated.value.gameState.stateVersion).toBe(15);
    expect(migrated.value.gameState.loanState).toEqual({
      loans: [],
      nextLoanNumber: 1,
    });
    expect(
      migrated.value.gameState.workforceState.supplierStock[
        "resource.vehicle-parts"
      ],
    ).toBe(240);
    expect(validateState(migrated.value.gameState).ok).toBe(true);
  });

  it("migrates an M14 schema 12 save to bounded M15 ledger archives", () => {
    const source = envelope("m14-profile", 1);
    const legacyState = JSON.parse(JSON.stringify(source.gameState)) as Record<
      string,
      unknown
    >;
    legacyState.stateVersion = 12;
    delete legacyState.journalArchive;
    const legacy = {
      ...source,
      schemaVersion: 12,
      contentVersion: "12",
      gameState: legacyState,
    };

    const migrated = decodeSave(JSON.stringify(legacy));
    expect(migrated).toMatchObject({ ok: true, migrated: true });
    if (!migrated.ok) return;
    expect(migrated.value.schemaVersion).toBe(15);
    expect(migrated.value.gameState.stateVersion).toBe(15);
    expect(migrated.value.gameState.journalArchive).toEqual({
      archivedTransactionCount: 0,
      throughMinute: 0,
      openingBalances: {},
      months: [],
      pinnedTransactions: [],
    });
    expect(migrated.value.gameState.journal).toEqual(source.gameState.journal);
    expect(validateState(migrated.value.gameState).ok).toBe(true);
  });

  it("migrates an M15 schema 13 save with sound property ownership defaults", () => {
    const source = envelope("m15-property-profile", 1);
    const legacyState = JSON.parse(JSON.stringify(source.gameState)) as Record<
      string,
      unknown
    >;
    legacyState.stateVersion = 13;
    const personal = legacyState.personal as Record<string, unknown>;
    delete personal.homePropertyId;
    const realEstate = legacyState.realEstate as Record<string, unknown>;
    delete realEstate.rentReceivablesCents;
    delete realEstate.rentClaims;
    const properties = realEstate.properties as Array<Record<string, unknown>>;
    for (const property of properties) {
      delete property.condition;
      delete property.purchaseMarketIndexBps;
    }
    const accounts = legacyState.accounts as Record<string, unknown>;
    delete accounts["account.asset.property_rent_receivable"];
    delete accounts["account.asset.property_tenant_deposit_escrow"];
    delete accounts["account.liability.property_tenant_deposits"];
    const legacy = {
      ...source,
      schemaVersion: 13,
      contentVersion: "13",
      gameState: legacyState,
    };

    const migrated = decodeSave(JSON.stringify(legacy));
    expect(migrated).toMatchObject({ ok: true, migrated: true });
    if (!migrated.ok) return;
    expect(migrated.value.schemaVersion).toBe(15);
    expect(migrated.value.gameState.stateVersion).toBe(15);
    expect(migrated.value.gameState.personal.homePropertyId).toBeNull();
    expect(migrated.value.gameState.realEstate.rentReceivablesCents).toBe(0);
    expect(migrated.value.gameState.realEstate.rentClaims).toEqual([]);
    expect(
      migrated.value.gameState.realEstate.properties.every(
        (property) => property.condition === 100,
      ),
    ).toBe(true);
    expect(migrated.value.gameState.journal).toEqual(source.gameState.journal);
    expect(validateState(migrated.value.gameState).ok).toBe(true);
  });

  it("commits new slots, verifies writes, checks revisions and retains backups", async () => {
    const storage = new MemoryStorage();
    const writer = new ImmediateWriter();
    await commitProfile(storage, writer, envelope(), null);
    expect(loadProfile(storage, "slot-a")?.profileName).toBe("Test Profile");
    const updated = envelope("slot-a", 1, 20_000);
    const saved = await commitProfile(storage, writer, updated, 0);
    expect(saved.backupCreated).toBe(true);
    expect(loadProfile(storage, "slot-a")?.gameState.revision).toBe(1);
    expect(findRecoveryBackup(storage, "slot-a")?.gameState.revision).toBe(0);
    await expect(
      commitProfile(storage, writer, envelope("slot-a", 2), 0),
    ).rejects.toThrow(/revision changed/i);
    expect(storage.getItem(backupKey("slot-a", 0))).not.toBeNull();
  });

  it("blocks a write when the backup cannot be written and preserves the primary", async () => {
    const storage = new MemoryStorage();
    const writer = new ImmediateWriter();
    await commitProfile(storage, writer, envelope(), null);
    const primaryBefore = storage.getItem(primaryKey("slot-a"));
    storage.failOnKey = backupKey("slot-a", 0);
    await expect(
      commitProfile(storage, writer, envelope("slot-a", 1), 0),
    ).rejects.toThrow(/quota exceeded/i);
    expect(storage.getItem(primaryKey("slot-a"))).toBe(primaryBefore);
  });

  it("offers explicit backup recovery while preserving corrupt source data", async () => {
    const storage = new MemoryStorage();
    const writer = new ImmediateWriter();
    await commitProfile(storage, writer, envelope(), null);
    await commitProfile(storage, writer, envelope("slot-a", 1, 20_000), 0);
    storage.setItem(primaryKey("slot-a"), "{corrupt");
    const recovered = await recoverProfileFromBackup(
      storage,
      writer,
      "slot-a",
      0,
      30_000,
    );
    expect(recovered.gameState.revision).toBe(0);
    expect(recovered.revision).toBe(1);
    expect(loadProfile(storage, "slot-a")?.revision).toBe(1);
    expect(storage.getItem("neon-syndicate:rejected:slot-a:30000")).toBe(
      "{corrupt",
    );
  });

  it("imports into a fresh slot and resets its wall anchor without awarding export gap time", () => {
    const source = envelope("old-slot", 4, 1_000);
    const prepared = prepareImport(exportProfile(source), "new-slot", 99_000);
    expect(prepared.envelope.profileId).toBe("new-slot");
    expect(prepared.envelope.clock.lastCreditedWallMs).toBe(99_000);
    expect(prepared.envelope.clock.remainderMs).toBe(2_000);
    expect(prepared.envelope.gameState.clockMinute).toBe(
      source.gameState.clockMinute,
    );
    expect(prepared.preview.profileName).toBe("Test Profile");
  });

  it("does not treat an unavailable exclusive lock as writable", async () => {
    const unavailable: WriterCoordinator = {
      withExclusiveLock: async () => {
        throw new Error("Exclusive browser writing is unavailable.");
      },
    };
    await expect(
      commitProfile(new MemoryStorage(), unavailable, envelope(), null),
    ).rejects.toThrow(/exclusive browser writing/i);
  });

  it("allows one concurrent writer and rejects the other without a stale overwrite", async () => {
    const storage = new MemoryStorage();
    const coordinator = new WebLocksCoordinator(
      new TestLockManager() as unknown as LockManager,
    );
    await commitProfile(storage, coordinator, envelope(), null);
    const writes = await Promise.allSettled([
      commitProfile(storage, coordinator, envelope("slot-a", 1, 20_000), 0),
      commitProfile(storage, coordinator, envelope("slot-a", 1, 20_001), 0),
    ]);
    expect(
      writes.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      writes.filter((result) => result.status === "rejected"),
    ).toHaveLength(1);
    expect(loadProfile(storage, "slot-a")?.revision).toBe(1);
  });
});
