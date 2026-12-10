import type { Difficulty, ClockState } from "../application/clock";
import { validateState } from "../engine";
import type { GameState } from "../engine";
import { initializePersonalState } from "../engine/personal";
import { initializeRealEstateState } from "../engine/realEstate";
import { initializeBusinessState } from "../engine/businesses";
import { initializeWorkforceState } from "../engine/workforce";
import { initialSupplierStock } from "../content/workforce";
import { initializeEventSystem } from "../engine/events";
import {
  initializeFactionProperties,
  initializeOrganizationState,
} from "../engine/organizations";
import {
  createInitialRivalEconomyState,
  initializeRivalEconomy,
} from "../engine/rivals";
import { initializeTerritory } from "../engine/territory";
import { initializeManagement } from "../engine/management";
import { initializeCampaign } from "../engine/campaign";
import { PROPERTY_DEFINITIONS } from "../content/city";
import { defaultBusinessName } from "../engine/businessNames";

export const SAVE_FORMAT = "neon-syndicate-save";
export const CURRENT_SCHEMA_VERSION = 15;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export type SaveEnvelope = {
  format: typeof SAVE_FORMAT;
  schemaVersion: 15;
  contentVersion: string;
  gameVersion: string;
  buildId: string;
  profileId: string;
  profileName: string;
  createdAtWallMs: number;
  updatedAtWallMs: number;
  revision: number;
  difficulty: Difficulty;
  clock: ClockState;
  gameState: GameState;
};

export type DecodeResult =
  | { ok: true; value: SaveEnvelope; migrated: boolean }
  | { ok: false; error: string };

export function createEnvelope(input: {
  profileId: string;
  profileName: string;
  wallNowMs: number;
  difficulty: Difficulty;
  clock: ClockState;
  gameState: GameState;
  contentVersion?: string;
}): SaveEnvelope {
  const envelope: SaveEnvelope = {
    format: SAVE_FORMAT,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    contentVersion: input.contentVersion ?? "15",
    gameVersion: __APP_VERSION__,
    buildId: __BUILD_ID__,
    profileId: input.profileId,
    profileName: input.profileName,
    createdAtWallMs: input.wallNowMs,
    updatedAtWallMs: input.wallNowMs,
    revision: input.gameState.revision,
    difficulty: input.difficulty,
    clock: { ...input.clock },
    gameState: input.gameState,
  };
  const validation = validateEnvelope(envelope);
  if (!validation.ok) throw new TypeError(validation.error);
  return envelope;
}

export function decodeSave(
  raw: string,
  maxBytes = MAX_IMPORT_BYTES,
): DecodeResult {
  if (new TextEncoder().encode(raw).byteLength > maxBytes) {
    return {
      ok: false,
      error: "Save exceeds the configured import size limit.",
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return { ok: false, error: "Save is not valid JSON." };
  }
  if (!isRecord(parsed) || containsDangerousKeys(parsed)) {
    return { ok: false, error: "Save must be a safe JSON object." };
  }
  const migrated = migrateEnvelope(parsed);
  if (!migrated.ok) return migrated;
  const validation = validateEnvelope(migrated.value);
  return validation.ok
    ? { ok: true, value: migrated.value, migrated: migrated.migrated }
    : { ok: false, error: validation.error };
}

export function validateEnvelope(
  value: unknown,
): { ok: true } | { ok: false; error: string } {
  if (!isRecord(value)) return invalid("Save envelope must be an object.");
  if (value.format !== SAVE_FORMAT)
    return invalid("Save format is not recognized.");
  if (value.schemaVersion !== CURRENT_SCHEMA_VERSION)
    return invalid("Save schema is not supported.");
  if (
    typeof value.profileId !== "string" ||
    !/^[a-zA-Z0-9_-]{1,80}$/.test(value.profileId)
  )
    return invalid("Profile ID is invalid.");
  if (
    typeof value.profileName !== "string" ||
    value.profileName.trim().length < 1 ||
    value.profileName.length > 80
  )
    return invalid("Profile name is invalid.");
  if (
    typeof value.gameVersion !== "string" ||
    typeof value.buildId !== "string" ||
    typeof value.contentVersion !== "string"
  )
    return invalid("Save version metadata is invalid.");
  if (
    !isSafeTime(value.createdAtWallMs) ||
    !isSafeTime(value.updatedAtWallMs) ||
    value.updatedAtWallMs < value.createdAtWallMs
  )
    return invalid("Save timestamps are invalid.");
  if (
    typeof value.revision !== "number" ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 0
  )
    return invalid("Save revision is invalid.");
  if (!isDifficulty(value.difficulty))
    return invalid("Save difficulty is invalid.");
  const clockValue = isRecord(value.clock) ? value.clock : null;
  if (
    !clockValue ||
    !isSafeTime(clockValue.lastCreditedWallMs) ||
    typeof clockValue.gameMinuteMs !== "number" ||
    !Number.isSafeInteger(clockValue.gameMinuteMs) ||
    clockValue.gameMinuteMs <= 0 ||
    typeof clockValue.remainderMs !== "number" ||
    !Number.isSafeInteger(clockValue.remainderMs) ||
    clockValue.remainderMs < 0 ||
    clockValue.remainderMs >= clockValue.gameMinuteMs
  )
    return invalid("Save clock is invalid.");
  if (!isRecord(value.gameState)) return invalid("Game state is missing.");
  const gameStateValidation = validateState(
    value.gameState as unknown as GameState,
  );
  if (!gameStateValidation.ok)
    return invalid(
      `Game state is invalid: ${gameStateValidation.error.message}`,
    );
  return { ok: true };
}

function migrateEnvelope(record: Record<string, unknown>): DecodeResult {
  if (record.schemaVersion === CURRENT_SCHEMA_VERSION)
    return {
      ok: true,
      value: record as unknown as SaveEnvelope,
      migrated: false,
    };
  if (record.schemaVersion === 14 && record.format === SAVE_FORMAT)
    return migrateV14ToV15({
      ok: true,
      value: record as unknown as SaveEnvelope,
      migrated: false,
    });
  if (record.schemaVersion === 13 && record.format === SAVE_FORMAT)
    return migrateV14ToV15(
      migrateV13ToV14({
        ok: true,
        value: record as unknown as SaveEnvelope,
        migrated: false,
      }),
    );
  if (record.schemaVersion === 0 && record.format === SAVE_FORMAT) {
    const migrated: Record<string, unknown> = {
      ...record,
      schemaVersion: 1,
      revision:
        Number.isSafeInteger(record.revision) && Number(record.revision) >= 0
          ? record.revision
          : 0,
      contentVersion:
        typeof record.contentVersion === "string" ? record.contentVersion : "1",
      buildId: typeof record.buildId === "string" ? record.buildId : "pre-m00",
    };
    const toV3 = migrateLegacyToV3(migrated);
    return toV3.ok
      ? migrateToV12(
          migrateV6ToV7(
            migrateV5ToV6(
              migrateV4ToV5(
                migrateV3ToV4(toV3.value as unknown as Record<string, unknown>),
              ),
            ),
          ),
        )
      : toV3;
  }
  if (record.schemaVersion === 1 && record.format === SAVE_FORMAT) {
    const toV3 = migrateLegacyToV3(record);
    return toV3.ok
      ? migrateToV12(
          migrateV6ToV7(
            migrateV5ToV6(
              migrateV4ToV5(
                migrateV3ToV4(toV3.value as unknown as Record<string, unknown>),
              ),
            ),
          ),
        )
      : toV3;
  }
  if (record.schemaVersion === 2 && record.format === SAVE_FORMAT) {
    const toV3 = migrateV2ToV3(record);
    return toV3.ok
      ? migrateToV12(
          migrateV6ToV7(
            migrateV5ToV6(
              migrateV4ToV5(
                migrateV3ToV4(toV3.value as unknown as Record<string, unknown>),
              ),
            ),
          ),
        )
      : toV3;
  }
  if (record.schemaVersion === 3 && record.format === SAVE_FORMAT)
    return migrateToV12(
      migrateV6ToV7(migrateV5ToV6(migrateV4ToV5(migrateV3ToV4(record)))),
    );
  if (record.schemaVersion === 4 && record.format === SAVE_FORMAT)
    return migrateToV12(
      migrateV6ToV7(
        migrateV5ToV6(
          migrateV4ToV5({
            ok: true,
            value: record as unknown as SaveEnvelope,
            migrated: false,
          }),
        ),
      ),
    );
  if (record.schemaVersion === 5 && record.format === SAVE_FORMAT)
    return migrateToV12(
      migrateV6ToV7(
        migrateV5ToV6({
          ok: true,
          value: record as unknown as SaveEnvelope,
          migrated: false,
        }),
      ),
    );
  if (record.schemaVersion === 6 && record.format === SAVE_FORMAT)
    return migrateToV12(
      migrateV6ToV7({
        ok: true,
        value: record as unknown as SaveEnvelope,
        migrated: false,
      }),
    );
  if (record.schemaVersion === 7 && record.format === SAVE_FORMAT)
    return migrateToV12({
      ok: true,
      value: record as unknown as SaveEnvelope,
      migrated: false,
    });
  if (record.schemaVersion === 8 && record.format === SAVE_FORMAT)
    return migrateV12ToV13(
      migrateV11ToV12(
        migrateV10ToV11(
          migrateV9ToV10(
            migrateV8ToV9({
              ok: true,
              value: record as unknown as SaveEnvelope,
              migrated: false,
            }),
          ),
        ),
      ),
    );
  if (record.schemaVersion === 9 && record.format === SAVE_FORMAT)
    return migrateV12ToV13(
      migrateV11ToV12(
        migrateV10ToV11(
          migrateV9ToV10({
            ok: true,
            value: record as unknown as SaveEnvelope,
            migrated: false,
          }),
        ),
      ),
    );
  if (record.schemaVersion === 10 && record.format === SAVE_FORMAT)
    return migrateV12ToV13(
      migrateV11ToV12(
        migrateV10ToV11({
          ok: true,
          value: record as unknown as SaveEnvelope,
          migrated: false,
        }),
      ),
    );
  if (record.schemaVersion === 11 && record.format === SAVE_FORMAT)
    return migrateV12ToV13(
      migrateV11ToV12({
        ok: true,
        value: record as unknown as SaveEnvelope,
        migrated: false,
      }),
    );
  if (record.schemaVersion === 12 && record.format === SAVE_FORMAT)
    return migrateV12ToV13({
      ok: true,
      value: record as unknown as SaveEnvelope,
      migrated: false,
    });
  return {
    ok: false,
    error: "Save schema is newer or has no supported migration.",
  };
}

function migrateV4ToV5(previous: DecodeResult): DecodeResult {
  if (!previous.ok) return previous;
  const record = previous.value as unknown as Record<string, unknown>;
  if (!isRecord(record.gameState))
    return { ok: false, error: "Save game state is missing." };
  const legacy = record.gameState;
  if (legacy.stateVersion !== 4 || !isRecord(legacy.accounts))
    return { ok: false, error: "M06 game state cannot migrate to M07." };
  const accounts = { ...legacy.accounts };
  for (const id of [
    "account.player.payroll_arrears",
    "account.expense.payroll",
    "account.expense.external_delivery",
    "account.expense.supply_loss",
    "account.expense.vehicle_maintenance",
  ]) {
    if (!(id in accounts))
      accounts[id] = { id, currency: "USD", balanceCents: 0 };
  }
  const businesses =
    isRecord(legacy.businessState) &&
    Array.isArray(legacy.businessState.businesses)
      ? legacy.businessState.businesses.map((item) =>
          isRecord(item)
            ? {
                ...item,
                assignedEmployeeIds: [],
                inboundUnits: 0,
                inboundCostCents: 0,
              }
            : item,
        )
      : [];
  const personal = isRecord(legacy.personal)
    ? {
        ...legacy.personal,
        vehicles: Array.isArray(legacy.personal.vehicles)
          ? legacy.personal.vehicles.map((item) =>
              isRecord(item)
                ? { ...item, condition: 100, assignedOperationId: null }
                : item,
            )
          : [],
      }
    : legacy.personal;
  const gameState = {
    ...legacy,
    stateVersion: 5,
    accounts,
    personal,
    businessState: isRecord(legacy.businessState)
      ? { ...legacy.businessState, businesses }
      : initializeBusinessState(),
    workforceState: initializeWorkforceState(),
  };
  return {
    ok: true,
    value: {
      ...record,
      schemaVersion: 5,
      contentVersion: "5",
      gameState,
    } as unknown as SaveEnvelope,
    migrated: true,
  };
}

function migrateV5ToV6(previous: DecodeResult): DecodeResult {
  if (!previous.ok) return previous;
  const record = previous.value as unknown as Record<string, unknown>;
  if (!isRecord(record.gameState))
    return { ok: false, error: "Save game state is missing." };
  const legacy = record.gameState;
  if (
    legacy.stateVersion !== 5 ||
    !isRecord(legacy.accounts) ||
    !Array.isArray(legacy.scheduledTasks) ||
    !Number.isSafeInteger(legacy.nextId) ||
    !Number.isSafeInteger(legacy.clockMinute)
  )
    return { ok: false, error: "M07 game state cannot migrate to M08." };
  const accounts = { ...legacy.accounts };
  if (!("account.expense.event_resolution" in accounts))
    accounts["account.expense.event_resolution"] = {
      id: "account.expense.event_resolution",
      currency: "USD",
      balanceCents: 0,
    };
  const runtime = initializeEventSystem(
    Number(legacy.clockMinute),
    Number(legacy.nextId),
  );
  const previousTasks = (legacy.scheduledTasks as unknown[]).filter(
    (task) =>
      !isRecord(task) ||
      ![
        "event_check",
        "event_deadline",
        "heat_recovery",
        "police_closure_end",
      ].includes(String(task.kind)),
  );
  const gameState = {
    ...legacy,
    stateVersion: 6,
    accounts,
    nextId: runtime.nextId,
    scheduledTasks: [...previousTasks, ...runtime.scheduledTasks],
    eventSystem: runtime.eventSystem,
  };
  return {
    ok: true,
    value: {
      ...record,
      schemaVersion: 6,
      contentVersion: "6",
      gameState,
    } as unknown as SaveEnvelope,
    migrated: true,
  };
}

function migrateV6ToV7(previous: DecodeResult): DecodeResult {
  if (!previous.ok) return previous;
  const record = previous.value as unknown as Record<string, unknown>;
  if (!isRecord(record.gameState))
    return { ok: false, error: "Save game state is missing." };
  const legacy = record.gameState;
  if (
    legacy.stateVersion !== 6 ||
    !isRecord(legacy.accounts) ||
    !isRecord(legacy.personal)
  )
    return { ok: false, error: "M08 game state cannot migrate to M09." };
  const runtime = initializeOrganizationState();
  const oldReputation = legacy.personal.streetReputation;
  const streetReputation =
    Number.isSafeInteger(oldReputation) &&
    Number(oldReputation) >= 0 &&
    Number(oldReputation) <= 100
      ? Number(oldReputation)
      : 0;
  const gameState = {
    ...legacy,
    stateVersion: 7,
    accounts: { ...legacy.accounts, ...runtime.accounts },
    personal: { ...legacy.personal, streetReputation },
    organizationState: runtime.organizationState,
  };
  const withFactionProperties = initializeFactionProperties(
    gameState as unknown as GameState,
  );
  if (!withFactionProperties.ok)
    return {
      ok: false,
      error:
        "M08 save cannot safely initialize faction property assets: " +
        withFactionProperties.error.message,
    };
  return {
    ok: true,
    value: {
      ...record,
      schemaVersion: 7,
      contentVersion: "7",
      gameState: withFactionProperties.value,
    } as unknown as SaveEnvelope,
    migrated: true,
  };
}

function migrateV7ToV8(previous: DecodeResult): DecodeResult {
  if (!previous.ok) return previous;
  const record = previous.value as unknown as Record<string, unknown>;
  if (!isRecord(record.gameState))
    return { ok: false, error: "Save game state is missing." };
  const legacy = record.gameState;
  if (
    legacy.stateVersion !== 7 ||
    !isRecord(legacy.accounts) ||
    !Array.isArray(legacy.scheduledTasks)
  )
    return { ok: false, error: "M09 game state cannot migrate to M10." };
  const gameState = {
    ...legacy,
    stateVersion: 8,
    scheduledTasks: (legacy.scheduledTasks as unknown[]).filter(
      (task) => !isRecord(task) || task.kind !== "rival_decision",
    ),
    rivalEconomyState: createInitialRivalEconomyState(),
  } as unknown as GameState;
  const initialized = initializeRivalEconomy(gameState);
  if (!initialized.ok)
    return {
      ok: false,
      error: "M09 save cannot safely initialize rival accounts.",
    };
  return {
    ok: true,
    value: {
      ...record,
      schemaVersion: 8,
      contentVersion: "8",
      gameState: initialized.value,
    } as unknown as SaveEnvelope,
    migrated: true,
  };
}

function migrateToV12(previous: DecodeResult): DecodeResult {
  return migrateV12ToV13(
    migrateV11ToV12(migrateV10ToV11(migrateToV10(previous))),
  );
}

function migrateToV10(previous: DecodeResult): DecodeResult {
  return migrateV9ToV10(migrateV8ToV9(migrateV7ToV8(previous)));
}

function migrateV8ToV9(previous: DecodeResult): DecodeResult {
  if (!previous.ok) return previous;
  const record = previous.value as unknown as Record<string, unknown>;
  if (!isRecord(record.gameState))
    return { ok: false, error: "Save game state is missing." };
  const legacy = record.gameState;
  if (
    legacy.stateVersion !== 8 ||
    !isRecord(legacy.accounts) ||
    !Array.isArray(legacy.scheduledTasks) ||
    !isRecord(legacy.realEstate) ||
    !Array.isArray(legacy.realEstate.properties)
  )
    return { ok: false, error: "M10 game state cannot migrate to M11." };
  const properties = legacy.realEstate.properties.map((property) =>
    isRecord(property) ? { ...property, developedTypeId: null } : property,
  );
  const gameState = {
    ...legacy,
    stateVersion: 9,
    realEstate: { ...legacy.realEstate, properties },
    scheduledTasks: (legacy.scheduledTasks as unknown[]).filter(
      (task) =>
        !isRecord(task) ||
        (task.kind !== "territory_update" &&
          task.kind !== "development_completion"),
    ),
    territoryState: undefined,
  } as unknown as GameState;
  const initialized = initializeTerritory(gameState);
  if (!initialized.ok)
    return {
      ok: false,
      error: "M10 save cannot safely initialize territory accounts and state.",
    };
  return {
    ok: true,
    value: {
      ...record,
      schemaVersion: 9,
      contentVersion: "9",
      gameState: initialized.value,
    } as unknown as SaveEnvelope,
    migrated: true,
  };
}

function migrateV9ToV10(previous: DecodeResult): DecodeResult {
  if (!previous.ok) return previous;
  const record = previous.value as unknown as Record<string, unknown>;
  if (!isRecord(record.gameState))
    return { ok: false, error: "Save game state is missing." };
  const legacy = record.gameState;
  if (
    legacy.stateVersion !== 9 ||
    !isRecord(legacy.accounts) ||
    !Array.isArray(legacy.scheduledTasks) ||
    !isRecord(legacy.businessState) ||
    !Array.isArray(legacy.businessState.businesses)
  )
    return { ok: false, error: "M11 game state cannot migrate to M12." };
  const accounts = { ...legacy.accounts };
  accounts["account.expense.business_maintenance"] ??= {
    id: "account.expense.business_maintenance",
    currency: "USD",
    balanceCents: 0,
  };
  const businesses = legacy.businessState.businesses.map((business) =>
    isRecord(business) ? { ...business, equipmentCondition: 100 } : business,
  );
  const gameState = {
    ...legacy,
    stateVersion: 10,
    accounts,
    businessState: { ...legacy.businessState, businesses },
    scheduledTasks: (legacy.scheduledTasks as unknown[]).filter(
      (task) => !isRecord(task) || task.kind !== "management_review",
    ),
    managementState: undefined,
  } as unknown as GameState;
  const initialized = initializeManagement(gameState);
  if (!initialized.ok)
    return {
      ok: false,
      error: "M11 save cannot safely initialize manager policy state.",
    };
  return {
    ok: true,
    value: {
      ...record,
      schemaVersion: 10,
      contentVersion: "10",
      gameState: initialized.value,
    } as unknown as SaveEnvelope,
    migrated: true,
  };
}

function migrateV10ToV11(previous: DecodeResult): DecodeResult {
  if (!previous.ok) return previous;
  const record = previous.value as unknown as Record<string, unknown>;
  if (!isRecord(record.gameState))
    return { ok: false, error: "Save game state is missing." };
  const legacy = record.gameState;
  if (
    legacy.stateVersion !== 10 ||
    !Array.isArray(legacy.scheduledTasks) ||
    !isRecord(legacy.managementState)
  )
    return { ok: false, error: "M12 game state cannot migrate to M13." };
  const gameState = {
    ...legacy,
    stateVersion: 11,
    scheduledTasks: (legacy.scheduledTasks as unknown[]).filter(
      (task) => !isRecord(task) || task.kind !== "campaign_review",
    ),
    campaignState: undefined,
  } as unknown as GameState;
  const initialized = initializeCampaign(gameState);
  if (!initialized.ok)
    return {
      ok: false,
      error: "M12 save cannot safely initialize campaign progress.",
    };
  return {
    ok: true,
    value: {
      ...record,
      schemaVersion: 11,
      contentVersion: "11",
      gameState: initialized.value,
    } as unknown as SaveEnvelope,
    migrated: true,
  };
}

function migrateV11ToV12(previous: DecodeResult): DecodeResult {
  if (!previous.ok) return previous;
  const record = previous.value as unknown as Record<string, unknown>;
  if (!isRecord(record.gameState))
    return { ok: false, error: "Save game state is missing." };
  const legacy = record.gameState;
  if (
    legacy.stateVersion !== 11 ||
    !isRecord(legacy.accounts) ||
    !isRecord(legacy.personal) ||
    !Array.isArray(legacy.personal.vehicles) ||
    !isRecord(legacy.workforceState) ||
    !isRecord(legacy.workforceState.supplierStock) ||
    !isRecord(legacy.rivalEconomyState) ||
    !isRecord(legacy.rivalEconomyState.supplierPriceBps)
  )
    return { ok: false, error: "M13 game state cannot migrate to M14." };
  const accounts = { ...legacy.accounts };
  for (const id of [
    "account.player.loan_liability",
    "account.player.loan_arrears",
    "account.expense.loan_interest",
  ])
    accounts[id] ??= { id, currency: "USD", balanceCents: 0 };
  const supplierStock = {
    ...initialSupplierStock(),
    ...legacy.workforceState.supplierStock,
  };
  const supplierPriceBps = {
    ...Object.fromEntries(
      Object.keys(initialSupplierStock()).map((resourceId) => [
        resourceId,
        10_000,
      ]),
    ),
    ...legacy.rivalEconomyState.supplierPriceBps,
  };
  const vehicles = legacy.personal.vehicles.map((vehicle) =>
    isRecord(vehicle) ? { ...vehicle, upgradeLevel: 0 } : vehicle,
  );
  const gameState = {
    ...legacy,
    stateVersion: 12,
    accounts,
    personal: { ...legacy.personal, vehicles },
    workforceState: { ...legacy.workforceState, supplierStock },
    rivalEconomyState: {
      ...legacy.rivalEconomyState,
      supplierPriceBps,
    },
    loanState: { loans: [], nextLoanNumber: 1 },
  } as unknown as GameState;
  return {
    ok: true,
    value: {
      ...record,
      schemaVersion: 12,
      contentVersion: "12",
      gameState,
    } as unknown as SaveEnvelope,
    migrated: true,
  };
}

function migrateV12ToV13(previous: DecodeResult): DecodeResult {
  return migrateV14ToV15(migrateV13ToV14(migrateV12ToV13Base(previous)));
}

function migrateV12ToV13Base(previous: DecodeResult): DecodeResult {
  if (!previous.ok) return previous;
  const record = previous.value as unknown as Record<string, unknown>;
  if (!isRecord(record.gameState) || record.gameState.stateVersion !== 12)
    return { ok: false, error: "M14 game state cannot migrate to M15." };
  const gameState = {
    ...record.gameState,
    stateVersion: 13,
    journalArchive: {
      archivedTransactionCount: 0,
      throughMinute: 0,
      openingBalances: {},
      months: [],
      pinnedTransactions: [],
    },
  } as unknown as GameState;
  return {
    ok: true,
    value: {
      ...record,
      schemaVersion: 13,
      contentVersion: "13",
      gameState,
    } as unknown as SaveEnvelope,
    migrated: true,
  };
}

function migrateV13ToV14(previous: DecodeResult): DecodeResult {
  if (!previous.ok) return previous;
  const record = previous.value as unknown as Record<string, unknown>;
  if (
    !isRecord(record.gameState) ||
    record.gameState.stateVersion !== 13 ||
    !isRecord(record.gameState.personal) ||
    !isRecord(record.gameState.realEstate) ||
    !Array.isArray(record.gameState.realEstate.properties) ||
    !Array.isArray(record.gameState.realEstate.leases) ||
    !isRecord(record.gameState.accounts) ||
    !isRecord(record.gameState.rivalEconomyState)
  )
    return { ok: false, error: "M15 game state cannot migrate to M21." };
  const gameState = record.gameState as Record<string, unknown>;
  const realEstateV13 = gameState.realEstate as Record<string, unknown>;
  const personalV13 = gameState.personal as Record<string, unknown>;
  const accountsV13 = gameState.accounts as Record<string, unknown>;
  const economy = gameState.rivalEconomyState as Record<string, unknown>;
  const indexes = isRecord(economy.districtAssetPriceBps)
    ? economy.districtAssetPriceBps
    : {};
  const districtByProperty = new Map(
    PROPERTY_DEFINITIONS.map((definition) => [
      definition.id,
      definition.districtId,
    ]),
  );
  const accounts = { ...accountsV13 };
  for (const id of [
    "account.income.property_sale_gain",
    "account.asset.property_rent_receivable",
    "account.liability.property_tenant_deposits",
    "account.asset.property_tenant_deposit_escrow",
    "account.expense.property_maintenance",
    "account.expense.property_legal",
    "account.expense.property_rent_receivable_writeoff",
  ])
    accounts[id] ??= { id, currency: "USD", balanceCents: 0 };
  const properties = (realEstateV13.properties as unknown[]).map((entry) => {
    if (!isRecord(entry) || typeof entry.propertyId !== "string") return entry;
    const districtId = districtByProperty.get(entry.propertyId);
    const index = districtId ? indexes[districtId] : undefined;
    return {
      ...entry,
      condition: 100,
      purchaseMarketIndexBps:
        Number.isSafeInteger(index) && Number(index) >= 8_000
          ? Number(index)
          : 10_000,
    };
  });
  const leases = (realEstateV13.leases as unknown[]).map((entry) =>
    isRecord(entry) ? { ...entry, tenantProfileId: null } : entry,
  );
  const realEstate = {
    ...realEstateV13,
    properties,
    leases,
    rentReceivablesCents: 0,
    rentClaims: [],
  };
  const migratedState = {
    ...gameState,
    stateVersion: 14,
    accounts,
    personal: { ...personalV13, homePropertyId: null },
    realEstate,
  } as unknown as GameState;
  return {
    ok: true,
    value: {
      ...record,
      schemaVersion: 14,
      contentVersion: "14",
      gameState: migratedState,
    } as unknown as SaveEnvelope,
    migrated: true,
  };
}

function migrateV14ToV15(previous: DecodeResult): DecodeResult {
  if (!previous.ok) return previous;
  const record = previous.value as unknown as Record<string, unknown>;
  if (
    !isRecord(record.gameState) ||
    record.gameState.stateVersion !== 14 ||
    !isRecord(record.gameState.businessState) ||
    !Array.isArray(record.gameState.businessState.businesses)
  )
    return { ok: false, error: "M22 game state cannot migrate to M23." };
  const gameState = record.gameState as Record<string, unknown>;
  const businessState = gameState.businessState as Record<string, unknown>;
  const businesses = (businessState.businesses as unknown[]).map((entry) => {
    if (
      !isRecord(entry) ||
      typeof entry.definitionId !== "string" ||
      typeof entry.propertyId !== "string"
    )
      return entry;
    return {
      ...entry,
      name: defaultBusinessName(entry.definitionId, entry.propertyId),
    };
  });
  const migratedState = {
    ...gameState,
    stateVersion: 15,
    businessState: { ...businessState, businesses },
  } as unknown as GameState;
  const validation = validateState(migratedState);
  if (!validation.ok)
    return {
      ok: false,
      error: "M22 save cannot safely initialize business trading names.",
    };
  return {
    ok: true,
    value: {
      ...record,
      schemaVersion: 15,
      contentVersion: "15",
      gameState: migratedState,
    } as unknown as SaveEnvelope,
    migrated: true,
  };
}

function migrateV3ToV4(record: Record<string, unknown>): DecodeResult {
  if (!isRecord(record.gameState))
    return { ok: false, error: "Save game state is missing." };
  const legacy = record.gameState;
  if (
    legacy.stateVersion !== 3 ||
    !isRecord(legacy.accounts) ||
    !Array.isArray(legacy.scheduledTasks)
  )
    return { ok: false, error: "M05 game state cannot migrate to M06." };
  const accounts = { ...legacy.accounts };
  for (const id of [
    "account.asset.business_equipment",
    "account.asset.business_inventory",
    "account.expense.business_revenue",
    "account.expense.business_cogs",
    "account.expense.business_operating",
    "account.expense.business_closure",
    "account.player.business_arrears",
  ]) {
    if (!(id in accounts))
      accounts[id] = { id, currency: "USD", balanceCents: 0 };
  }
  const gameState = {
    ...legacy,
    stateVersion: 4,
    accounts,
    businessState: initializeBusinessState(),
  };
  return {
    ok: true,
    value: {
      ...record,
      schemaVersion: 4,
      contentVersion: "4",
      gameState,
    } as unknown as SaveEnvelope,
    migrated: true,
  };
}

function migrateLegacyToV3(record: Record<string, unknown>): DecodeResult {
  const personal = migrateV1ToV2(record);
  if (!personal.ok) return personal;
  return migrateV2ToV3(personal.value as unknown as Record<string, unknown>);
}

function migrateV1ToV2(record: Record<string, unknown>): DecodeResult {
  if (!isRecord(record.gameState))
    return { ok: false, error: "Save game state is missing." };
  const legacy = record.gameState;
  if (legacy.stateVersion !== 1 && legacy.stateVersion !== 2)
    return { ok: false, error: "Game state has no supported migration." };
  if (!isRecord(legacy.accounts) || !isRecord(legacy.rng))
    return { ok: false, error: "Legacy game accounts or RNG are invalid." };

  const accounts = { ...legacy.accounts };
  for (const [id, balanceCents] of [
    ["account.player.arrears", 0],
    ["account.expense.rent", 0],
    ["account.expense.living", 0],
    ["account.asset.vehicles", 0],
  ] as const) {
    if (!(id in accounts)) accounts[id] = { id, currency: "USD", balanceCents };
  }

  let personal = legacy.personal;
  let rng = legacy.rng;
  let nextId = legacy.nextId;
  let scheduledTasks = legacy.scheduledTasks;
  if (!personal) {
    if (
      typeof legacy.clockMinute !== "number" ||
      !Number.isSafeInteger(legacy.clockMinute) ||
      typeof legacy.playerId !== "string" ||
      typeof record.profileName !== "string" ||
      typeof nextId !== "number" ||
      !Number.isSafeInteger(nextId) ||
      !Array.isArray(scheduledTasks)
    )
      return {
        ok: false,
        error: "Legacy game state cannot initialize personal systems.",
      };
    const initialized = initializePersonalState({
      playerName: record.profileName,
      difficulty: isDifficulty(record.difficulty)
        ? record.difficulty
        : "standard",
      clockMinute: legacy.clockMinute,
      rng: rng as GameState["rng"],
      nextId,
    });
    personal = initialized.personal;
    rng = initialized.rng;
    nextId = initialized.nextId;
    scheduledTasks = [
      ...(scheduledTasks as unknown[]),
      ...initialized.scheduledTasks,
    ];
  }

  const gameState = {
    ...legacy,
    stateVersion: 2,
    accounts,
    rng,
    nextId,
    scheduledTasks,
    personal,
  };
  const migrated: Record<string, unknown> = {
    ...record,
    schemaVersion: 2,
    contentVersion: "2",
    gameState,
  };
  return {
    ok: true,
    value: migrated as unknown as SaveEnvelope,
    migrated: true,
  };
}

function migrateV2ToV3(record: Record<string, unknown>): DecodeResult {
  if (!isRecord(record.gameState))
    return { ok: false, error: "Save game state is missing." };
  const legacy = record.gameState;
  if (
    legacy.stateVersion !== 2 ||
    !isRecord(legacy.accounts) ||
    !Array.isArray(legacy.scheduledTasks) ||
    typeof legacy.clockMinute !== "number" ||
    !Number.isSafeInteger(legacy.clockMinute) ||
    typeof legacy.nextId !== "number" ||
    !Number.isSafeInteger(legacy.nextId)
  )
    return { ok: false, error: "M02/M04 game state cannot migrate to M05." };

  const accounts = { ...legacy.accounts };
  for (const id of [
    "account.asset.properties",
    "account.asset.lease_deposits",
    "account.player.property_arrears",
    "account.expense.property_rent",
    "account.expense.property_sale_loss",
  ]) {
    if (!(id in accounts))
      accounts[id] = { id, currency: "USD", balanceCents: 0 };
  }
  let initialized: ReturnType<typeof initializeRealEstateState>;
  try {
    initialized = initializeRealEstateState({
      clockMinute: legacy.clockMinute,
      nextId: legacy.nextId,
    });
  } catch {
    return {
      ok: false,
      error: "Legacy game clock cannot initialize city leases.",
    };
  }
  const gameState = {
    ...legacy,
    stateVersion: 3,
    accounts,
    nextId: initialized.nextId,
    scheduledTasks: [
      ...(legacy.scheduledTasks as unknown[]),
      ...initialized.scheduledTasks,
    ],
    realEstate: initialized.realEstate,
  };
  return {
    ok: true,
    value: {
      ...record,
      schemaVersion: 3,
      contentVersion: "3",
      gameState,
    } as unknown as SaveEnvelope,
    migrated: true,
  };
}

function containsDangerousKeys(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsDangerousKeys);
  if (!isRecord(value)) return false;
  return Object.entries(value).some(
    ([key, child]) =>
      ["__proto__", "prototype", "constructor"].includes(key) ||
      containsDangerousKeys(child),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSafeTime(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isDifficulty(value: unknown): value is Difficulty {
  return (
    value === "casual" ||
    value === "standard" ||
    value === "ruthless" ||
    value === "hardcore"
  );
}

function invalid(error: string): { ok: false; error: string } {
  return { ok: false, error };
}
