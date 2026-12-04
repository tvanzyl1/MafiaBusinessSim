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

function initial(cash = 2_000_000): GameState {
  const result = createInitialState({ seed: 1806, startingCashCents: cash });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

describe("M05 city and property market", () => {
  it("validates the fixed twelve-district map, four property types and parcel catalog", () => {
    expect(validateCityContent()).toEqual([]);
    expect(DISTRICT_DEFINITIONS).toHaveLength(12);
    expect(
      DISTRICT_DEFINITIONS.filter(
        (district) => district.initiallyAccessible,
      ).map((district) => district.name),
    ).toEqual(["West End", "Southside", "Old Town"]);
    expect(PROPERTY_TYPE_DEFINITIONS).toHaveLength(4);
    expect(PROPERTY_DEFINITIONS).toHaveLength(24);
    expect(
      new Set(PROPERTY_DEFINITIONS.map((property) => property.parcelId)).size,
    ).toBe(24);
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
});
