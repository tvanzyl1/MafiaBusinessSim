import { describe, expect, it } from "vitest";
import {
  advance,
  canonicalState,
  createInitialState,
  execute,
  validateState,
} from "../../src/engine";
import {
  DISTRICT_DEFINITIONS,
  PROPERTY_DEFINITIONS,
} from "../../src/content/city";
import {
  DEVELOPMENT_BUILD_COST_CENTS_BY_PROPERTY,
  DEVELOPMENT_BUILD_MINUTES,
  DEVELOPMENT_POPULATION_UNITS,
  MAX_MINOR_FACTIONS,
} from "../../src/content/territory";
import { eventCanTarget } from "../../src/engine/events";
import { recordLedgerTransaction } from "../../src/engine/ledger";

function initial(seed = 1986, cash = 2_000_000) {
  const result = createInitialState({ seed, startingCashCents: cash });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

describe("M11 territory and finite development", () => {
  it("keeps geography fixed across seeds and normalizes each district to 100", () => {
    const first = initial(1);
    const second = initial(0xabcdef);
    expect(PROPERTY_DEFINITIONS).toHaveLength(27);
    expect(
      first.realEstate.properties.map((property) => property.propertyId),
    ).toEqual(PROPERTY_DEFINITIONS.map((property) => property.id));
    expect(
      second.realEstate.properties.map((property) => property.propertyId),
    ).toEqual(
      first.realEstate.properties.map((property) => property.propertyId),
    );
    for (const district of DISTRICT_DEFINITIONS) {
      const influence = first.territoryState.districtInfluence[district.id]!;
      expect(
        Object.values(influence.shares).reduce((sum, n) => sum + n, 0),
      ).toBe(100);
      expect(
        second.territoryState.districtInfluence[district.id]!.shares,
      ).toEqual(influence.shares);
    }
    expect(validateState(first).ok).toBe(true);
  });

  it("decays prior influence scores and recalculates dominance on the daily tick", () => {
    const state = initial();
    const districtId = "district.north-beach";
    state.territoryState.districtInfluence[districtId]!.scores = {
      independent: 1_000,
      "organization.vipers": 10_000,
      "organization.dockside-kings": 500,
      "organization.moretti-family": 0,
      "organization.black-palm-syndicate": 0,
    };
    const tick = advance(state, 1_440);
    if (!tick.ok) throw new Error(tick.error.message);
    const influence = tick.value.territoryState.districtInfluence[districtId]!;
    expect(influence.scores["organization.vipers"]).toBe(9_900);
    expect(influence.dominantOrganizationId).toBe("organization.vipers");
    expect(Object.values(influence.shares).reduce((sum, n) => sum + n, 0)).toBe(
      100,
    );
    expect(validateState(tick.value).ok).toBe(true);
  });

  it("builds a vacant predefined parcel once and settles escrow into property value", () => {
    let state = initial(1986, 3_000_000);
    const propertyId = "property.southside-development-lot";
    const purchase = execute(state, {
      type: "buyProperty",
      requestId: "buy-development-site",
      propertyId,
    });
    if (!purchase.ok) throw new Error(purchase.error.message);
    state = purchase.value;
    const built = execute(state, {
      type: "developProperty",
      requestId: "start-development",
      propertyId,
    });
    if (!built.ok) throw new Error(built.error.message);
    state = built.value;
    expect(
      state.accounts["account.asset.development_escrow"]?.balanceCents,
    ).toBe(DEVELOPMENT_BUILD_COST_CENTS_BY_PROPERTY[propertyId]);
    const beforeDuplicate = canonicalState(state);
    const duplicate = execute(state, {
      type: "developProperty",
      requestId: "duplicate-development",
      propertyId,
    });
    expect(duplicate).toMatchObject({
      ok: false,
      error: { code: "INVALID_PROPERTY" },
    });
    expect(canonicalState(state)).toBe(beforeDuplicate);
    const sale = execute(state, {
      type: "sellProperty",
      requestId: "sell-in-progress-site",
      propertyId,
    });
    expect(sale).toMatchObject({
      ok: false,
      error: { code: "INVALID_PROPERTY" },
    });

    const complete = advance(state, DEVELOPMENT_BUILD_MINUTES);
    if (!complete.ok) throw new Error(complete.error.message);
    state = complete.value;
    expect(
      state.realEstate.properties.find(
        (property) => property.propertyId === propertyId,
      ),
    ).toMatchObject({
      ownerId: state.playerId,
      developedTypeId: "property-type.commercial",
      bookValueCents:
        PROPERTY_DEFINITIONS.find((property) => property.id === propertyId)!
          .purchasePriceCents +
        DEVELOPMENT_BUILD_COST_CENTS_BY_PROPERTY[propertyId]!,
    });
    expect(
      state.accounts["account.asset.development_escrow"]?.balanceCents,
    ).toBe(0);
    expect(
      state.territoryState.districtPopulationUnits["district.southside"],
    ).toBe(10_000 + DEVELOPMENT_POPULATION_UNITS);
    expect(
      state.eventSystem.news.some((entry) =>
        entry.headline.includes("commercial building opens"),
      ),
    ).toBe(true);
    expect(validateState(state).ok).toBe(true);
  });

  it("rejects development that cannot be fully funded without changing state", () => {
    const propertyId = "property.southside-development-lot";
    const state = initial(1986, 300_000);
    const purchase = execute(state, {
      type: "buyProperty",
      requestId: "buy-site-with-no-build-funds",
      propertyId,
    });
    expect(purchase.ok).toBe(true);
    if (!purchase.ok) return;
    const before = canonicalState(purchase.value);
    const result = execute(purchase.value, {
      type: "developProperty",
      requestId: "unfunded-development",
      propertyId,
    });
    expect(result).toMatchObject({
      ok: false,
      error: { code: "INSUFFICIENT_FUNDS" },
    });
    expect(canonicalState(purchase.value)).toBe(before);
  });

  it("gates district dispute events on both factions having local influence", () => {
    const state = initial();
    const args = [
      "event.district.dispute",
      "district",
      "district",
      "district.southside",
    ] as const;
    expect(eventCanTarget(state, ...args)).toBe(false);
    const southside =
      state.territoryState.districtInfluence["district.southside"]!;
    const shares = { ...southside.shares };
    shares["organization.vipers"] = 25;
    shares["organization.dockside-kings"] = 25;
    shares.independent = 50;
    state.territoryState.districtInfluence["district.southside"] = {
      ...southside,
      shares,
      dominantOrganizationId: null,
      contested: true,
    };
    expect(eventCanTarget(state, ...args)).toBe(true);
  });

  it("bounds seeded faction emergence and collapses an unfunded faction", () => {
    const year = advance(initial(1986), 365 * 1_440);
    if (!year.ok) throw new Error(year.error.message);
    expect(year.value.territoryState.minorFactions.length).toBeGreaterThan(0);
    expect(year.value.territoryState.minorFactions.length).toBeLessThanOrEqual(
      MAX_MINOR_FACTIONS,
    );
    const archivedCapitalizations = year.value.journalArchive.months.reduce(
      (total, month) =>
        total +
        (month.transactionCountsByCause.minor_faction_capitalization ?? 0),
      0,
    );
    const retainedCapitalizations = year.value.journal.filter(
      (transaction) => transaction.cause === "minor_faction_capitalization",
    ).length;
    expect(archivedCapitalizations + retainedCapitalizations).toBe(
      year.value.territoryState.minorFactions.length,
    );
    expect(validateState(year.value).ok).toBe(true);
    const minor = year.value.territoryState.minorFactions.find(
      (entry) => entry.status === "active",
    );
    expect(minor).toBeDefined();
    if (!minor) return;
    const treasury = year.value.accounts[minor.treasuryAccountId]!;
    const targetBalance = 1_000;
    const adjustment = targetBalance - treasury.balanceCents;
    const emptied = recordLedgerTransaction(year.value, {
      requestId: "test-reduce-minor-treasury",
      minute: year.value.clockMinute,
      cause: "transfer",
      postings: [
        { accountId: treasury.id, deltaCents: adjustment },
        {
          accountId: "account.external.minor_faction_capital",
          deltaCents: -adjustment,
        },
      ],
    });
    if (!emptied.ok) throw new Error(emptied.error.message);
    const nextDay = advance(
      emptied.value,
      emptied.value.territoryState.nextUpdateMinute,
    );
    if (!nextDay.ok) throw new Error(nextDay.error.message);
    expect(
      nextDay.value.territoryState.minorFactions.find(
        (entry) => entry.organizationId === minor.organizationId,
      )?.status,
    ).toBe("collapsed");
    expect(
      nextDay.value.journal.some(
        (entry) => entry.cause === "minor_faction_collapse",
      ),
    ).toBe(true);
    expect(validateState(nextDay.value).ok).toBe(true);
  }, 60_000);
});
