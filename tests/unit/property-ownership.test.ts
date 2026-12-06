import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  advance,
  createInitialState,
  execute,
  validateState,
  type GameState,
} from "../../src/engine";
import { PROPERTY_DEFINITIONS } from "../../src/content/city";

function initial(seed = 31021, cash = 2_000_000): GameState {
  const result = createInitialState({ seed, startingCashCents: cash });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function command(state: GameState, action: Record<string, unknown>): GameState {
  const result = execute(state, {
    ...action,
    requestId: `m21:${state.revision}:${String(action.type)}`,
  } as Parameters<typeof execute>[1]);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function buyPalmCourt(state: GameState): GameState {
  return command(state, {
    type: "buyProperty",
    propertyId: "property.southside-corner-flat",
  });
}

describe("M21 useful property ownership", () => {
  it("lets the player live in an owned flat without charging home rent", () => {
    let state = buyPalmCourt(initial());
    state = command(state, {
      type: "occupyOwnedProperty",
      propertyId: "property.southside-corner-flat",
    });
    expect(state.personal.homePropertyId).toBe(
      "property.southside-corner-flat",
    );
    const before = state.accounts["account.player.cash"]!.balanceCents;
    const result = advance(state, 1_440);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.accounts["account.player.cash"]!.balanceCents).toBe(
      before - 1_000,
    );
    expect(
      result.value.journal.some(
        (entry) => entry.requestId === "daily:rent:1440",
      ),
    ).toBe(false);
    expect(validateState(result.value).ok).toBe(true);
  });

  it("lists an owned vacant property, accepts a reliable tenant, and receives rent", () => {
    let state = buyPalmCourt(initial());
    state = command(state, {
      type: "listOwnedProperty",
      propertyId: "property.southside-corner-flat",
      listed: true,
    });
    state = command(state, {
      type: "leaseToTenant",
      propertyId: "property.southside-corner-flat",
      tenantProfileId: "tenant.steady",
    });
    const lease = state.realEstate.leases.find(
      (entry) =>
        entry.landlordId === state.playerId && entry.status === "active",
    )!;
    expect(lease.dailyRentCents).toBe(2_400);
    expect(lease.depositHeldCents).toBe(4_800);
    expect(
      state.accounts["account.asset.property_tenant_deposit_escrow"]
        ?.balanceCents,
    ).toBe(4_800);
    const result = advance(state, 1_440);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      result.value.journal.some(
        (entry) =>
          entry.cause === "property_rent_income" &&
          entry.requestId === `property:rent:${lease.leaseId}:1440`,
      ),
    ).toBe(true);
    expect(result.value.realEstate.rentReceivablesCents).toBe(0);
    expect(validateState(result.value).ok).toBe(true);
  });

  it("requires a vacant rental listing to be removed before sale", () => {
    let state = buyPalmCourt(initial());
    state = command(state, {
      type: "listOwnedProperty",
      propertyId: "property.southside-corner-flat",
      listed: true,
    });
    const result = execute(state, {
      type: "sellProperty",
      requestId: "m21:sale:listed-property",
      propertyId: "property.southside-corner-flat",
    });
    expect(result.ok).toBe(false);
    expect(
      state.realEstate.properties.find(
        (entry) => entry.propertyId === "property.southside-corner-flat",
      )?.forLease,
    ).toBe(true);
  });

  it("rejects renting out a home and repairs without enough cash atomically", () => {
    let homeState = buyPalmCourt(initial());
    homeState = command(homeState, {
      type: "occupyOwnedProperty",
      propertyId: "property.southside-corner-flat",
    });
    const listedHome = execute(homeState, {
      type: "listOwnedProperty",
      requestId: "m21:home:cannot-list",
      propertyId: "property.southside-corner-flat",
      listed: true,
    });
    expect(listedHome.ok).toBe(false);
    expect(homeState.personal.homePropertyId).toBe(
      "property.southside-corner-flat",
    );
    expect(
      homeState.realEstate.properties.find(
        (entry) => entry.propertyId === "property.southside-corner-flat",
      )?.forLease,
    ).toBe(false);

    let cashless = buyPalmCourt(initial(31021, 525_000));
    cashless = {
      ...cashless,
      realEstate: {
        ...cashless.realEstate,
        properties: cashless.realEstate.properties.map((entry) =>
          entry.propertyId === "property.southside-corner-flat"
            ? { ...entry, condition: 80 }
            : entry,
        ),
      },
    };
    const before = cashless;
    const repair = execute(cashless, {
      type: "repairProperty",
      requestId: "m21:repair:insufficient",
      propertyId: "property.southside-corner-flat",
    });
    expect(repair.ok).toBe(false);
    expect(cashless).toBe(before);
    expect(cashless.accounts["account.player.cash"]?.balanceCents).toBe(0);
  });

  it("records a seeded missed payment and resolves a civil rent claim once", () => {
    let state: GameState | undefined;
    let leaseId = "";
    for (let seed = 1; seed <= 40 && !state; seed += 1) {
      let candidate = buyPalmCourt(initial(seed));
      candidate = command(candidate, {
        type: "listOwnedProperty",
        propertyId: "property.southside-corner-flat",
        listed: true,
      });
      candidate = command(candidate, {
        type: "leaseToTenant",
        propertyId: "property.southside-corner-flat",
        tenantProfileId: "tenant.riskier",
      });
      leaseId = candidate.realEstate.leases.find(
        (entry) =>
          entry.landlordId === candidate.playerId && entry.status === "active",
      )!.leaseId;
      const dayOne = advance(candidate, 1_440);
      if (!dayOne.ok) throw new Error(dayOne.error.message);
      if (dayOne.value.realEstate.rentReceivablesCents > 0)
        state = dayOne.value;
    }
    expect(state).toBeDefined();
    if (!state) return;
    expect(state.realEstate.rentReceivablesCents).toBe(3_000);
    expect(
      state.accounts["account.asset.property_rent_receivable"]?.balanceCents,
    ).toBe(3_000);
    state = command(state, {
      type: "filePropertyRentClaim",
      leaseId,
    });
    const claim = state.realEstate.rentClaims[0]!;
    const result = advance(state, claim.dueMinute);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const settledClaim = result.value.realEstate.rentClaims[0]!;
    expect(settledClaim.status).toBe("resolved");
    expect(["recovered", "written_off"]).toContain(settledClaim.outcome);
    const journalLength = result.value.journal.length;
    const repeated = advance(result.value, claim.dueMinute);
    expect(repeated.ok).toBe(true);
    if (!repeated.ok) return;
    expect(repeated.value.journal).toHaveLength(journalLength);
    expect(validateState(repeated.value).ok).toBe(true);
  });

  it("repairs condition atomically and reflects condition in sale value", () => {
    let state = buyPalmCourt(initial());
    state = {
      ...state,
      realEstate: {
        ...state.realEstate,
        properties: state.realEstate.properties.map((property) =>
          property.propertyId === "property.southside-corner-flat"
            ? { ...property, condition: 80 }
            : property,
        ),
      },
    };
    const repaired = command(state, {
      type: "repairProperty",
      propertyId: "property.southside-corner-flat",
    });
    expect(
      repaired.realEstate.properties.find(
        (property) => property.propertyId === "property.southside-corner-flat",
      )?.condition,
    ).toBe(100);
    expect(repaired.journal.at(-1)?.cause).toBe("property_maintenance");

    const flatDefinition = PROPERTY_DEFINITIONS.find(
      (entry) => entry.id === "property.southside-corner-flat",
    )!;
    const lowerValue = {
      ...repaired,
      rivalEconomyState: {
        ...repaired.rivalEconomyState,
        districtAssetPriceBps: {
          ...repaired.rivalEconomyState.districtAssetPriceBps,
          [flatDefinition.districtId]: 8_000,
        },
      },
    };
    const soldLow = execute(lowerValue, {
      type: "sellProperty",
      requestId: "m21:sale:low-market",
      propertyId: flatDefinition.id,
    });
    expect(soldLow.ok).toBe(true);
    if (!soldLow.ok) return;
    expect(soldLow.value.journal.at(-1)?.postings).toContainEqual({
      accountId: "account.expense.property_sale_loss",
      deltaCents: 168_000,
    });
    expect(validateState(soldLow.value).ok).toBe(true);
  });

  it("lets market conditions move above and below the opening index", () => {
    const state = initial(31021);
    const result = advance(state, 1_440);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const values = Object.values(
      result.value.rivalEconomyState.districtAssetPriceBps,
    );
    expect(values.some((value) => value > 10_000)).toBe(true);
    expect(values.some((value) => value < 10_000)).toBe(true);
    expect(values.every((value) => value >= 8_000 && value <= 15_000)).toBe(
      true,
    );
    expect(validateState(result.value).ok).toBe(true);
  });

  it("keeps seeded market ticks bounded and replayable across generated seeds", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 100_000 }), (seed) => {
        const start = initial(seed);
        const first = advance(start, 1_440);
        const replay = advance(initial(seed), 1_440);
        expect(first.ok).toBe(true);
        expect(replay.ok).toBe(true);
        if (!first.ok || !replay.ok) return;
        expect(first.value.rivalEconomyState.districtAssetPriceBps).toEqual(
          replay.value.rivalEconomyState.districtAssetPriceBps,
        );
        expect(
          Object.values(
            first.value.rivalEconomyState.districtAssetPriceBps,
          ).every((index) => index >= 8_000 && index <= 15_000),
        ).toBe(true);
        expect(validateState(first.value).ok).toBe(true);
      }),
      { numRuns: 20, seed: 21_021 },
    );
  });
});
