import { describe, expect, it } from "vitest";
import {
  DISTRICT_DEFINITIONS,
  PROPERTY_DEFINITIONS,
  PROPERTY_TYPE_DEFINITIONS,
  validateCityContent,
} from "../../src/content/city";
import {
  advance,
  canonicalState,
  createInitialState,
  execute,
  validateState,
  type GameState,
} from "../../src/engine";
import { executeFactionBusinessCommand } from "../../src/engine/businesses";
import {
  executeFactionPropertyPurchase,
  playerLeaseAvailability,
  settlePropertyRentTask,
} from "../../src/engine/realEstate";

function initial(
  cash = 2_000_000,
  difficulty: "casual" | "standard" | "ruthless" | "hardcore" = "standard",
): GameState {
  const result = createInitialState({
    seed: 1806,
    startingCashCents: cash,
    difficulty,
  });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function factionOwnsMarketStall(state: GameState): GameState {
  const bought = executeFactionPropertyPurchase(
    state,
    {
      type: "buyProperty",
      requestId: "test:m18:rival-buys-market-stall",
      propertyId: "property.southside-market-stall",
    },
    "organization.moretti-family",
  );
  if (!bought.ok) throw new Error(bought.error.message);
  return bought.value;
}

describe("M05 city and property market", () => {
  it("validates the fixed map, development sites and parcel catalog", () => {
    expect(validateCityContent()).toEqual([]);
    expect(DISTRICT_DEFINITIONS).toHaveLength(12);
    expect(
      DISTRICT_DEFINITIONS.filter(
        (district) => district.initiallyAccessible,
      ).map((district) => district.name),
    ).toEqual(["West End", "Southside", "Old Town"]);
    expect(PROPERTY_TYPE_DEFINITIONS).toHaveLength(5);
    expect(PROPERTY_DEFINITIONS).toHaveLength(27);
    expect(
      new Set(PROPERTY_DEFINITIONS.map((property) => property.parcelId)).size,
    ).toBe(27);
    expect(validateState(initial())).toEqual({ ok: true, value: true });
  });

  it("buys and resells a listed property with balanced asset ledger entries", () => {
    const state = initial();
    const purchased = execute(state, {
      type: "buyProperty",
      requestId: "buy-southside-stall",
      propertyId: "property.southside-market-stall",
    });
    expect(purchased.ok).toBe(true);
    if (!purchased.ok) return;
    expect(purchased.value.accounts["account.player.cash"]?.balanceCents).toBe(
      1_350_000,
    );
    expect(
      purchased.value.accounts["account.asset.properties"]?.balanceCents,
    ).toBe(650_000);
    expect(
      purchased.value.realEstate.properties.find(
        (property) => property.propertyId === "property.southside-market-stall",
      ),
    ).toMatchObject({ ownerId: state.playerId, bookValueCents: 650_000 });

    const beforeDuplicate = canonicalState(purchased.value);
    const duplicate = execute(purchased.value, {
      type: "buyProperty",
      requestId: "buy-southside-stall-again",
      propertyId: "property.southside-market-stall",
    });
    expect(duplicate).toMatchObject({
      ok: false,
      error: { code: "INVALID_PROPERTY" },
    });
    expect(canonicalState(purchased.value)).toBe(beforeDuplicate);

    const sold = execute(purchased.value, {
      type: "sellProperty",
      requestId: "sell-southside-stall",
      propertyId: "property.southside-market-stall",
    });
    expect(sold.ok).toBe(true);
    if (!sold.ok) return;
    expect(sold.value.accounts["account.player.cash"]?.balanceCents).toBe(
      1_902_500,
    );
    expect(sold.value.accounts["account.asset.properties"]?.balanceCents).toBe(
      0,
    );
    expect(sold.value.journal.at(-1)?.cause).toBe("property_sale");
    expect(
      sold.value.realEstate.properties.find(
        (property) => property.propertyId === "property.southside-market-stall",
      ),
    ).toMatchObject({ ownerId: "owner.market", forSale: true, forLease: true });
    expect(validateState(sold.value).ok).toBe(true);
  });

  it("preserves an occupied tenant when the property changes owners", () => {
    const state = initial();
    const tenantBefore = state.realEstate.leases.find(
      (lease) => lease.propertyId === "property.west-end-tenanted-arcade",
    );
    expect(tenantBefore?.tenantId).toBe("tenant.arcade-vendor");
    const purchased = execute(state, {
      type: "buyProperty",
      requestId: "buy-tenanted-arcade",
      propertyId: "property.west-end-tenanted-arcade",
    });
    if (!purchased.ok) throw new Error(purchased.error.message);
    expect(purchased.value.realEstate.leases[0]).toMatchObject({
      tenantId: "tenant.arcade-vendor",
      tenantName: "Arcade Tailor",
      landlordId: state.playerId,
      status: "active",
    });

    const sold = execute(purchased.value, {
      type: "sellProperty",
      requestId: "sell-tenanted-arcade",
      propertyId: "property.west-end-tenanted-arcade",
    });
    if (!sold.ok) throw new Error(sold.error.message);
    expect(sold.value.realEstate.leases[0]).toMatchObject({
      tenantId: tenantBefore?.tenantId,
      tenantName: tenantBefore?.tenantName,
      landlordId: "owner.market",
      status: "active",
    });
    expect(validateState(sold.value).ok).toBe(true);
  });

  it("rejects a conflicting lease and blocks acquisitions in locked districts", () => {
    const state = initial();
    const before = canonicalState(state);
    const occupied = execute(state, {
      type: "leaseProperty",
      requestId: "lease-occupied-arcade",
      propertyId: "property.west-end-tenanted-arcade",
    });
    expect(occupied).toMatchObject({
      ok: false,
      error: { code: "INVALID_LEASE" },
    });
    const locked = execute(state, {
      type: "buyProperty",
      requestId: "buy-locked-warehouse",
      propertyId: "property.port-freight-warehouse",
    });
    expect(locked).toMatchObject({
      ok: false,
      error: { code: "INVALID_PROPERTY" },
    });
    expect(locked.ok ? "" : locked.error.message).toMatch(/access opens/i);
    expect(canonicalState(state)).toBe(before);
  });

  it("records lease rent arrears, accepts repayment and refunds a clean lease deposit", () => {
    const created = initial(10_000);
    const leased = execute(created, {
      type: "leaseProperty",
      requestId: "lease-market-stall",
      propertyId: "property.southside-market-stall",
    });
    expect(leased.ok).toBe(true);
    if (!leased.ok) return;
    expect(leased.value.accounts["account.player.cash"]?.balanceCents).toBe(
      3_600,
    );
    expect(
      leased.value.accounts["account.asset.lease_deposits"]?.balanceCents,
    ).toBe(6_400);
    const firstDay = advance(leased.value, 1_440);
    expect(firstDay.ok).toBe(true);
    if (!firstDay.ok) return;
    expect(firstDay.value.realEstate.arrearsCents).toBe(3_200);
    expect(
      firstDay.value.accounts["account.player.property_arrears"]?.balanceCents,
    ).toBe(-3_200);
    expect(
      firstDay.value.journal.some(
        (transaction) => transaction.cause === "property_rent_arrear",
      ),
    ).toBe(true);
    const firstSettlementCount = firstDay.value.journal.filter(
      (transaction) => transaction.cause === "property_rent_arrear",
    ).length;
    const afterReload = JSON.parse(JSON.stringify(firstDay.value)) as GameState;
    const repeated = advance(afterReload, 1_440);
    expect(repeated.ok).toBe(true);
    if (!repeated.ok) return;
    expect(repeated.value.realEstate.arrearsCents).toBe(3_200);
    expect(
      repeated.value.journal.filter(
        (transaction) => transaction.cause === "property_rent_arrear",
      ),
    ).toHaveLength(firstSettlementCount);

    const credit = execute(repeated.value, {
      type: "scheduleCredit",
      requestId: "cash-for-property-arrears",
      dueMinute: 1_441,
      phase: 0,
      accountId: "account.player.cash",
      amountCents: 200_000,
    });
    if (!credit.ok) throw new Error(credit.error.message);
    const funded = advance(credit.value, 1_441);
    if (!funded.ok) throw new Error(funded.error.message);
    const paid = execute(funded.value, {
      type: "payPropertyArrears",
      requestId: "pay-property-arrears",
      amountCents: 3_200,
    });
    expect(paid.ok).toBe(true);
    if (!paid.ok) return;
    expect(paid.value.realEstate.arrearsCents).toBe(0);
    expect(
      paid.value.accounts["account.player.property_arrears"]?.balanceCents,
    ).toBe(0);
    const duplicateLease = execute(paid.value, {
      type: "leaseProperty",
      requestId: "lease-market-stall-again",
      propertyId: "property.southside-market-stall",
    });
    expect(duplicateLease).toMatchObject({
      ok: false,
      error: { code: "INVALID_LEASE" },
    });

    const termEnd = advance(paid.value, 14 * 1_440);
    expect(termEnd.ok).toBe(true);
    if (!termEnd.ok) return;
    expect(termEnd.value.realEstate.leases).toContainEqual(
      expect.objectContaining({
        propertyId: "property.southside-market-stall",
        status: "ended",
        depositHeldCents: 0,
        arrearsCents: 0,
      }),
    );
    expect(
      termEnd.value.accounts["account.asset.lease_deposits"]?.balanceCents,
    ).toBe(0);
    expect(
      termEnd.value.journal.some(
        (transaction) => transaction.cause === "property_deposit_refund",
      ),
    ).toBe(true);
    expect(validateState(termEnd.value).ok).toBe(true);
  });

  it("rejects an unaffordable purchase and lease atomically", () => {
    const state = initial(100);
    const before = canonicalState(state);
    const purchase = execute(state, {
      type: "buyProperty",
      requestId: "poor-purchase",
      propertyId: "property.southside-market-stall",
    });
    expect(purchase).toMatchObject({
      ok: false,
      error: { code: "INSUFFICIENT_FUNDS" },
    });
    const lease = execute(state, {
      type: "leaseProperty",
      requestId: "poor-lease",
      propertyId: "property.southside-market-stall",
    });
    expect(lease).toMatchObject({
      ok: false,
      error: { code: "INSUFFICIENT_FUNDS" },
    });
    expect(canonicalState(state)).toBe(before);
  });

  it.each(["casual", "standard"] as const)(
    "allows a vacant rival-faction lease on %s and preserves ownership",
    (difficulty) => {
      const rivalOwned = factionOwnsMarketStall(initial(2_000_000, difficulty));
      const faction = rivalOwned.organizationState.organizations.find(
        (organization) =>
          organization.organizationId === "organization.moretti-family",
      )!;
      const result = execute(rivalOwned, {
        type: "leaseProperty",
        requestId: `test:m18:lease:${difficulty}`,
        propertyId: "property.southside-market-stall",
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(
        result.value.realEstate.properties.find(
          (property) =>
            property.propertyId === "property.southside-market-stall",
        ),
      ).toMatchObject({
        ownerId: faction.organizationId,
        forSale: false,
        forLease: false,
      });
      expect(result.value.realEstate.leases.at(-1)).toMatchObject({
        landlordId: faction.organizationId,
        tenantId: result.value.playerId,
        status: "active",
      });
      expect(
        result.value.accounts[faction.treasuryAccountId]?.balanceCents,
      ).toBe(rivalOwned.accounts[faction.treasuryAccountId]?.balanceCents);
      expect(validateState(result.value).ok).toBe(true);

      const listedRival: GameState = {
        ...result.value,
        realEstate: {
          ...result.value.realEstate,
          properties: result.value.realEstate.properties.map((property) =>
            property.propertyId === "property.southside-market-stall"
              ? { ...property, forSale: true }
              : property,
          ),
        },
      };
      const purchase = execute(listedRival, {
        type: "buyProperty",
        requestId: `test:m18:purchase-rival:${difficulty}`,
        propertyId: "property.southside-market-stall",
      });
      expect(purchase).toMatchObject({
        ok: false,
        error: { code: "INVALID_PROPERTY" },
      });
      expect(purchase.ok ? "" : purchase.error.message).toMatch(
        /not available for player purchase/i,
      );
    },
  );

  it.each(["ruthless", "hardcore"] as const)(
    "rejects a direct rival-faction lease command atomically on %s",
    (difficulty) => {
      const rivalOwned = factionOwnsMarketStall(initial(2_000_000, difficulty));
      const before = canonicalState(rivalOwned);
      const result = execute(rivalOwned, {
        type: "leaseProperty",
        requestId: `test:m18:blocked-lease:${difficulty}`,
        propertyId: "property.southside-market-stall",
      });

      expect(result).toMatchObject({
        ok: false,
        error: { code: "INVALID_LEASE" },
      });
      expect(result.ok ? "" : result.error.message).toMatch(
        /Casual and Standard difficulty only/i,
      );
      expect(canonicalState(rivalOwned)).toBe(before);
    },
  );

  it("keeps rival businesses from occupying a property leased by the player", () => {
    const rivalOwned = factionOwnsMarketStall(initial(2_000_000, "casual"));
    const leased = execute(rivalOwned, {
      type: "leaseProperty",
      requestId: "test:m18:exclusive-occupancy:lease",
      propertyId: "property.southside-market-stall",
    });
    if (!leased.ok) throw new Error(leased.error.message);
    const before = canonicalState(leased.value);
    const rivalBusiness = executeFactionBusinessCommand(
      leased.value,
      {
        type: "establishBusiness",
        requestId: "test:m18:exclusive-occupancy:business",
        propertyId: "property.southside-market-stall",
        definitionId: "business.trading-stall",
      },
      "organization.moretti-family",
    );

    expect(rivalBusiness).toMatchObject({
      ok: false,
      error: { code: "INVALID_BUSINESS" },
    });
    expect(rivalBusiness.ok ? "" : rivalBusiness.error.message).toMatch(
      /occupied by an active tenant/i,
    );
    expect(canonicalState(leased.value)).toBe(before);
  });

  it("rejects a rival headquarters reserved from tenancy", () => {
    const state = initial(2_000_000, "standard");
    const before = canonicalState(state);
    const lease = execute(state, {
      type: "leaseProperty",
      requestId: "test:m18:reserved-headquarters",
      propertyId: "property.old-town-courtyard",
    });

    expect(lease).toMatchObject({
      ok: false,
      error: { code: "INVALID_LEASE" },
    });
    expect(lease.ok ? "" : lease.error.message).toMatch(/headquarters/i);
    expect(canonicalState(state)).toBe(before);
  });

  it("keeps player district access rules when a rival owns the property", () => {
    const state = initial(2_000_000, "standard");
    const before = canonicalState(state);
    const lease = execute(state, {
      type: "leaseProperty",
      requestId: "test:m18:locked-rival-property",
      propertyId: "property.port-freight-warehouse",
    });

    expect(lease).toMatchObject({
      ok: false,
      error: { code: "INVALID_LEASE" },
    });
    expect(lease.ok ? "" : lease.error.message).toMatch(/access opens/i);
    expect(canonicalState(state)).toBe(before);
  });

  it("rejects a rival lease when the refundable deposit is unaffordable", () => {
    const rivalOwned = factionOwnsMarketStall(initial(100, "casual"));
    const before = canonicalState(rivalOwned);
    const lease = execute(rivalOwned, {
      type: "leaseProperty",
      requestId: "test:m18:insufficient-deposit",
      propertyId: "property.southside-market-stall",
    });

    expect(lease).toMatchObject({
      ok: false,
      error: { code: "INSUFFICIENT_FUNDS" },
    });
    expect(canonicalState(rivalOwned)).toBe(before);
  });

  it("credits rival rent exactly once and collects arrears through the faction treasury", () => {
    const rivalOwned = factionOwnsMarketStall(initial(2_000_000, "casual"));
    const faction = rivalOwned.organizationState.organizations.find(
      (organization) =>
        organization.organizationId === "organization.moretti-family",
    )!;
    const leased = execute(rivalOwned, {
      type: "leaseProperty",
      requestId: "test:m18:rent:lease",
      propertyId: "property.southside-market-stall",
    });
    if (!leased.ok) throw new Error(leased.error.message);
    const leaseId = leased.value.realEstate.leases.at(-1)!.leaseId;

    const firstRent = advance(leased.value, 1_440);
    if (!firstRent.ok) throw new Error(firstRent.error.message);
    const firstRentTransaction = firstRent.value.journal.find(
      (entry) => entry.requestId === `property:rent:${leaseId}:1440`,
    );
    expect(firstRentTransaction).toMatchObject({
      cause: "property_rent",
      postings: expect.arrayContaining([
        { accountId: faction.treasuryAccountId, deltaCents: 3_200 },
      ]),
    });
    const cashAfterFirstRent =
      firstRent.value.accounts["account.player.cash"]!.balanceCents;
    const drained = execute(firstRent.value, {
      type: "transfer",
      requestId: "test:m18:rent:drain-cash-for-arrears",
      fromAccountId: "account.player.cash",
      toAccountId: "account.external.world",
      amountCents: cashAfterFirstRent,
    });
    if (!drained.ok) throw new Error(drained.error.message);
    const arrears = advance(drained.value, 2_880);
    if (!arrears.ok) throw new Error(arrears.error.message);
    expect(arrears.value.realEstate.arrearsCents).toBe(3_200);
    expect(
      arrears.value.journal
        .filter((entry) => entry.cause === "property_rent")
        .flatMap((entry) => entry.postings)
        .filter((posting) => posting.accountId === faction.treasuryAccountId)
        .reduce((total, posting) => total + posting.deltaCents, 0),
    ).toBe(3_200);

    const funded = execute(arrears.value, {
      type: "scheduleCredit",
      requestId: "test:m18:rent:restore-cash",
      dueMinute: 2_881,
      phase: 0,
      accountId: "account.player.cash",
      amountCents: 100_000,
    });
    if (!funded.ok) throw new Error(funded.error.message);
    const afterFunding = advance(funded.value, 2_881);
    if (!afterFunding.ok) throw new Error(afterFunding.error.message);
    const paid = execute(afterFunding.value, {
      type: "payPropertyArrears",
      requestId: "test:m18:rent:pay-arrears",
      amountCents: 3_200,
    });
    if (!paid.ok) throw new Error(paid.error.message);
    expect(paid.value.realEstate.arrearsCents).toBe(0);
    expect(
      paid.value.journal
        .at(-1)
        ?.postings.filter(
          (posting) => posting.accountId === faction.treasuryAccountId,
        ),
    ).toEqual([{ accountId: faction.treasuryAccountId, deltaCents: 3_200 }]);

    expect(validateState(paid.value).ok).toBe(true);
  });

  it("restores lease availability after expiry while keeping rival ownership and sale closed", () => {
    const rivalOwned = factionOwnsMarketStall(initial(2_000_000, "standard"));
    const faction = rivalOwned.organizationState.organizations.find(
      (organization) =>
        organization.organizationId === "organization.moretti-family",
    )!;
    const leased = execute(rivalOwned, {
      type: "leaseProperty",
      requestId: "test:m18:expiry:lease",
      propertyId: "property.southside-market-stall",
    });
    if (!leased.ok) throw new Error(leased.error.message);
    const business = execute(leased.value, {
      type: "establishBusiness",
      requestId: "test:m18:expiry:establish-business",
      propertyId: "property.southside-market-stall",
      definitionId: "business.trading-stall",
    });
    if (!business.ok) throw new Error(business.error.message);
    const lease = business.value.realEstate.leases.at(-1)!;
    const rentTask = business.value.scheduledTasks.find(
      (task) => task.kind === "property_rent" && task.leaseId === lease.leaseId,
    )!;
    const expiring: GameState = {
      ...business.value,
      clockMinute: lease.endsAtMinute - 1,
      realEstate: {
        ...business.value.realEstate,
        leases: business.value.realEstate.leases.map((entry) =>
          entry.leaseId === lease.leaseId
            ? { ...entry, nextRentMinute: lease.endsAtMinute }
            : entry,
        ),
      },
      scheduledTasks: business.value.scheduledTasks.map((task) =>
        task.kind === "property_rent" && task.leaseId === lease.leaseId
          ? { ...task, dueMinute: lease.endsAtMinute }
          : task,
      ),
    };
    const settled = settlePropertyRentTask(expiring, {
      id: rentTask.id,
      dueMinute: lease.endsAtMinute,
      phase: rentTask.phase,
      kind: "property_rent",
      leaseId: lease.leaseId,
    });
    if (!settled.ok) throw new Error(settled.error.message);

    expect(
      settled.value.realEstate.properties.find(
        (property) => property.propertyId === "property.southside-market-stall",
      ),
    ).toMatchObject({
      ownerId: faction.organizationId,
      forSale: false,
      forLease: true,
    });
    expect(
      settled.value.realEstate.leases.find(
        (entry) => entry.leaseId === lease.leaseId,
      )?.status,
    ).toBe("ended");
    expect(settled.value.businessState.businesses.at(-1)?.status).toBe(
      "closed",
    );
    expect(
      settled.value.accounts["account.asset.lease_deposits"]?.balanceCents,
    ).toBe(0);
  });

  it("credits a rival landlord when unpaid rent is offset against the deposit", () => {
    const rivalOwned = factionOwnsMarketStall(initial(6_400, "casual"));
    const faction = rivalOwned.organizationState.organizations.find(
      (organization) =>
        organization.organizationId === "organization.moretti-family",
    )!;
    const leased = execute(rivalOwned, {
      type: "leaseProperty",
      requestId: "test:m18:deposit-offset:lease",
      propertyId: "property.southside-market-stall",
    });
    if (!leased.ok) throw new Error(leased.error.message);
    const ended = advance(leased.value, 14 * 1_440);
    if (!ended.ok) throw new Error(ended.error.message);

    const offset = ended.value.journal.find(
      (entry) => entry.cause === "property_deposit_offset",
    );
    expect(offset?.postings).toEqual(
      expect.arrayContaining([
        { accountId: faction.treasuryAccountId, deltaCents: 6_400 },
        { accountId: "account.external.world", deltaCents: -6_400 },
      ]),
    );
    expect(ended.value.realEstate.arrearsCents).toBeGreaterThan(0);
    expect(
      ended.value.accounts["account.asset.lease_deposits"]?.balanceCents,
    ).toBe(0);
    expect(validateState(ended.value).ok).toBe(true);
  });

  it("keeps a dissolved faction's property and rent account but does not relist it", () => {
    const rivalOwned = factionOwnsMarketStall(initial(2_000_000, "casual"));
    const faction = rivalOwned.organizationState.organizations.find(
      (organization) =>
        organization.organizationId === "organization.moretti-family",
    )!;
    const leased = execute(rivalOwned, {
      type: "leaseProperty",
      requestId: "test:m18:dissolution:lease",
      propertyId: "property.southside-market-stall",
    });
    if (!leased.ok) throw new Error(leased.error.message);
    const lease = leased.value.realEstate.leases.at(-1)!;
    const rentTask = leased.value.scheduledTasks.find(
      (task) => task.kind === "property_rent" && task.leaseId === lease.leaseId,
    )!;
    const collapsed: GameState = {
      ...leased.value,
      clockMinute: lease.endsAtMinute - 1,
      organizationState: {
        ...leased.value.organizationState,
        organizations: leased.value.organizationState.organizations.map(
          (organization) =>
            organization.organizationId === faction.organizationId
              ? { ...organization, status: "dissolved" as const }
              : organization,
        ),
      },
      realEstate: {
        ...leased.value.realEstate,
        leases: leased.value.realEstate.leases.map((entry) =>
          entry.leaseId === lease.leaseId
            ? { ...entry, nextRentMinute: lease.endsAtMinute }
            : entry,
        ),
      },
      scheduledTasks: leased.value.scheduledTasks.map((task) =>
        task.kind === "property_rent" && task.leaseId === lease.leaseId
          ? { ...task, dueMinute: lease.endsAtMinute }
          : task,
      ),
    };
    const settled = settlePropertyRentTask(collapsed, {
      id: rentTask.id,
      dueMinute: lease.endsAtMinute,
      phase: rentTask.phase,
      kind: "property_rent",
      leaseId: lease.leaseId,
    });
    if (!settled.ok) throw new Error(settled.error.message);

    expect(
      settled.value.realEstate.properties.find(
        (property) => property.propertyId === "property.southside-market-stall",
      ),
    ).toMatchObject({
      ownerId: faction.organizationId,
      forSale: false,
      forLease: false,
    });
    expect(
      settled.value.accounts[faction.treasuryAccountId]?.balanceCents,
    ).toBe(collapsed.accounts[faction.treasuryAccountId]!.balanceCents + 3_200);
    expect(
      playerLeaseAvailability(settled.value, "property.southside-market-stall"),
    ).toMatchObject({
      available: false,
      reason:
        "This faction is no longer active, so its property is unavailable for lease.",
    });
  });
});
