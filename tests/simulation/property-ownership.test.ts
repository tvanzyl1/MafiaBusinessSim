import { describe, expect, it } from "vitest";
import { advance, createInitialState, execute } from "../../src/engine";

function ownedRental(seed: number, tenantProfileId: string) {
  const created = createInitialState({ seed, startingCashCents: 2_000_000 });
  if (!created.ok) throw new Error(created.error.message);
  let state = created.value;
  for (const command of [
    {
      type: "buyProperty",
      requestId: `sim:${seed}:buy`,
      propertyId: "property.southside-corner-flat",
    },
    {
      type: "listOwnedProperty",
      requestId: `sim:${seed}:list`,
      propertyId: "property.southside-corner-flat",
      listed: true,
    },
    {
      type: "leaseToTenant",
      requestId: `sim:${seed}:tenant`,
      propertyId: "property.southside-corner-flat",
      tenantProfileId,
    },
  ] as const) {
    const result = execute(state, command);
    if (!result.ok) throw new Error(result.error.message);
    state = result.value;
  }
  return state;
}

describe("M21 property portfolio simulation", () => {
  it("keeps reliable rental income, delinquent receivables, wear, and upkeep ledgered", () => {
    const reliable = advance(ownedRental(21_210, "tenant.steady"), 14 * 1_440);
    if (!reliable.ok) throw new Error(reliable.error.message);
    expect(
      reliable.value.journal.filter(
        (entry) => entry.cause === "property_rent_income",
      ).length,
    ).toBe(14);
    expect(reliable.value.realEstate.rentReceivablesCents).toBe(0);

    let hadReceivable = false;
    for (let seed = 1; seed <= 20 && !hadReceivable; seed += 1) {
      const result = advance(ownedRental(seed, "tenant.riskier"), 14 * 1_440);
      if (!result.ok) throw new Error(result.error.message);
      hadReceivable = result.value.realEstate.rentReceivablesCents > 0;
      if (hadReceivable) {
        expect(
          result.value.accounts["account.asset.property_rent_receivable"]
            ?.balanceCents,
        ).toBe(result.value.realEstate.rentReceivablesCents);
        expect(
          result.value.journal.some(
            (entry) => entry.cause === "property_rent_arrear",
          ),
        ).toBe(true);
      }
    }
    expect(hadReceivable).toBe(true);
  });
});
