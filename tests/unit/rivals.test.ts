import { describe, expect, it } from "vitest";
import {
  advance,
  canonicalState,
  createInitialState,
  execute,
  validateState,
} from "../../src/engine";
import { allocateWeightedDemand } from "../../src/engine/businesses";
import { BUSINESS_DEFINITIONS } from "../../src/content/business";
import { executeFactionPropertyPurchase } from "../../src/engine/realEstate";
import { recordLedgerTransaction } from "../../src/engine/ledger";
import { executeFactionBusinessCommand } from "../../src/engine/businesses";
import {
  currentSupplyUnitPriceCents,
  currentPropertyPriceCents,
  supplierPriceIndexBps,
} from "../../src/engine/marketPricing";
import { PROPERTY_DEFINITIONS } from "../../src/content/city";
import { SUPPLIER_STOCK_UNITS } from "../../src/content/workforce";
import type { GameState } from "../../src/engine";

function initial(seed = 86): GameState {
  const result = createInitialState({
    seed,
    startingCashCents: 1_000_000,
    playerName: "Inactive Owner",
  });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

describe("M10 rival economy and market", () => {
  it("allocates integer demand with capacity redistribution and stable ties", () => {
    expect(allocateWeightedDemand(10, [2, 8], [1, 1])).toEqual([2, 8]);
    expect(allocateWeightedDemand(5, [5, 5], [1, 1])).toEqual([3, 2]);
    expect(allocateWeightedDemand(20, [3, 4], [5, 1])).toEqual([3, 4]);
  });

  it("prices scarce supplier stock and owned parcels within bounded indexes", () => {
    const state = initial();
    const property = PROPERTY_DEFINITIONS.find(
      (entry) => entry.id === "property.southside-market-stall",
    )!;
    expect(currentPropertyPriceCents(state, property)).toBe(
      property.purchasePriceCents,
    );
    expect(supplierPriceIndexBps(SUPPLIER_STOCK_UNITS)).toBe(10_000);
    expect(supplierPriceIndexBps(0)).toBe(20_000);
    expect(supplierPriceIndexBps(-10)).toBe(20_000);
  });

  it("charges the indexed supplier price on business supply orders", () => {
    let state = initial();
    const run = (command: Parameters<typeof execute>[1]) => {
      const result = execute(state, command);
      if (!result.ok) throw new Error(result.error.message);
      state = result.value;
    };
    run({
      type: "leaseProperty",
      propertyId: "property.southside-market-stall",
      requestId: "test:market-price:lease",
    });
    run({
      type: "establishBusiness",
      propertyId: "property.southside-market-stall",
      definitionId: "business.trading-stall",
      requestId: "test:market-price:establish",
    });
    const businessId = state.businessState.businesses[0]!.businessId;
    run({
      type: "fundBusiness",
      businessId,
      amountCents: 100_000,
      requestId: "test:market-price:fund",
    });
    state = {
      ...state,
      rivalEconomyState: {
        ...state.rivalEconomyState,
        supplierPriceBps: {
          ...state.rivalEconomyState.supplierPriceBps,
          "resource.general-merchandise": 15_000,
        },
      },
    };
    const definition = BUSINESS_DEFINITIONS.find(
      (entry) => entry.id === "business.trading-stall",
    )!;
    const unitCost = currentSupplyUnitPriceCents(state, definition);
    run({
      type: "purchaseBusinessSupply",
      businessId,
      units: 10,
      requestId: "test:market-price:supply",
    });
    expect(state.businessState.businesses[0]?.stockCostCents).toBe(
      10 * unitCost,
    );
    expect(
      state.accounts["account.asset.business_inventory"]?.balanceCents,
    ).toBe(10 * unitCost);
    expect(validateState(state).ok).toBe(true);
  });

  it("makes scheduled, funded city changes without player commands", () => {
    const state = initial();
    const openingFactionCash = state.organizationState.organizations.map(
      (organization) =>
        state.accounts[organization.treasuryAccountId]?.balanceCents,
    );
    expect(openingFactionCash).toEqual([
      1_500_000, 1_500_000, 1_500_000, 1_500_000,
    ]);
    expect(state.accounts["account.external.rival_capital"]?.balanceCents).toBe(
      -6_000_000,
    );
    const result = advance(state, 360);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error.message);

    const cityChanged = result.value.realEstate.properties.some(
      (property) =>
        property.ownerId.startsWith("organization.") &&
        !state.realEstate.properties.some(
          (before) =>
            before.propertyId === property.propertyId &&
            before.ownerId === property.ownerId,
        ),
    );
    expect(cityChanged).toBe(true);
    expect(
      result.value.rivalEconomyState.factions.every(
        (faction) => faction.decisionCount === 1,
      ),
    ).toBe(true);
    expect(result.value.businessState.businesses.length).toBeGreaterThan(0);
    expect(
      result.value.businessState.businesses.every(
        (business) => business.establishedMinute === 360,
      ),
    ).toBe(true);
    expect(validateState(result.value).ok).toBe(true);
    for (const account of Object.values(result.value.accounts)) {
      expect(Number.isSafeInteger(account.balanceCents)).toBe(true);
    }
  });

  it("makes competing factions contend for one parcel atomically", () => {
    const state = initial();
    const first = executeFactionPropertyPurchase(
      state,
      {
        type: "buyProperty",
        propertyId: "property.southside-market-stall",
        requestId: "test:rival:purchase:first",
      },
      "organization.moretti-family",
    );
    expect(first.ok).toBe(true);
    if (!first.ok) throw new Error(first.error.message);
    const southsideMarket = PROPERTY_DEFINITIONS.find(
      (property) => property.id === "property.southside-market-stall",
    )!;
    expect(currentPropertyPriceCents(first.value, southsideMarket)).toBe(
      650_000,
    );
    const beforeRejectedAttempt = canonicalState(first.value);
    const second = executeFactionPropertyPurchase(
      first.value,
      {
        type: "buyProperty",
        propertyId: "property.southside-market-stall",
        requestId: "test:rival:purchase:second",
      },
      "organization.vipers",
    );
    expect(second).toMatchObject({
      ok: false,
      error: { code: "INVALID_PROPERTY" },
    });
    expect(canonicalState(first.value)).toBe(beforeRejectedAttempt);
    expect(validateState(first.value).ok).toBe(true);
  });

  it("lets rival factions transact in districts still locked to the player", () => {
    const state = initial();
    const vipers = state.organizationState.organizations.find(
      (organization) => organization.organizationId === "organization.vipers",
    )!;
    const capitalized = recordLedgerTransaction(state, {
      requestId: "test:rival:locked-district:capital",
      minute: 0,
      cause: "rival_capitalization",
      postings: [
        { accountId: vipers.treasuryAccountId, deltaCents: 500_000 },
        { accountId: "account.external.rival_capital", deltaCents: -500_000 },
      ],
    });
    expect(capitalized.ok).toBe(true);
    if (!capitalized.ok) throw new Error(capitalized.error.message);
    const result = executeFactionPropertyPurchase(
      capitalized.value,
      {
        type: "buyProperty",
        propertyId: "property.north-beach-kiosk",
        requestId: "test:rival:locked-district",
      },
      "organization.vipers",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error.message);
    expect(
      result.value.realEstate.properties.find(
        (property) => property.propertyId === "property.north-beach-kiosk",
      )?.ownerId,
    ).toBe("organization.vipers");
    expect(validateState(result.value).ok).toBe(true);
  });

  it("replays the same seeded market and varies across seeds", () => {
    const sameSeedA = advance(initial(1986), 30 * 1_440);
    const sameSeedB = advance(initial(1986), 30 * 1_440);
    const otherSeed = advance(initial(1987), 30 * 1_440);
    expect(sameSeedA.ok && sameSeedB.ok && otherSeed.ok).toBe(true);
    if (!sameSeedA.ok || !sameSeedB.ok || !otherSeed.ok) return;
    expect(canonicalState(sameSeedA.value)).toBe(
      canonicalState(sameSeedB.value),
    );
    expect(canonicalState(sameSeedA.value)).not.toBe(
      canonicalState(otherSeed.value),
    );
  });

  it("keeps no-player 365-day markets bounded and ledger-balanced", () => {
    const opening = initial(2026);
    const factions = opening.organizationState.organizations.filter(
      (organization) =>
        organization.kind === "faction" &&
        organization.organizationId !== "organization.moretti-family",
    );
    const withdrawals = factions.map((organization) => ({
      accountId: organization.treasuryAccountId,
      deltaCents: -1_400_000,
    }));
    const totalWithdrawal = withdrawals.reduce(
      (sum, posting) => sum - posting.deltaCents,
      0,
    );
    const limitedBudgets = recordLedgerTransaction(opening, {
      requestId: "test:rival:annual:bounded-budgets",
      minute: 0,
      cause: "rival_capitalization",
      postings: [
        ...withdrawals,
        {
          accountId: "account.external.rival_capital",
          deltaCents: totalWithdrawal,
        },
      ],
    });
    expect(limitedBudgets.ok).toBe(true);
    if (!limitedBudgets.ok) throw new Error(limitedBudgets.error.message);
    const result = advance(limitedBudgets.value, 365 * 1_440);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error.message);
    expect(validateState(result.value).ok).toBe(true);
    expect(result.value.businessState.businesses.length).toBeGreaterThan(0);
    expect(
      result.value.realEstate.properties.some((property) =>
        property.ownerId.startsWith("organization."),
      ),
    ).toBe(true);
    expect(
      result.value.businessState.businesses.filter(
        (business) => business.status === "active",
      ).length,
    ).toBeLessThanOrEqual(1);
    expect(result.value.rivalEconomyState.factions).toHaveLength(4);
    expect(
      result.value.scheduledTasks.filter(
        (task) => task.kind === "rival_decision",
      ),
    ).toHaveLength(1);
  }, 30_000);

  it("closes an underfunded faction business with its assets reconciled", () => {
    const decided = advance(initial(1986), 360);
    expect(decided.ok).toBe(true);
    if (!decided.ok) throw new Error(decided.error.message);
    const business = decided.value.businessState.businesses.find(
      (entry) => entry.status === "active",
    );
    expect(business).toBeDefined();
    if (!business) return;
    const organization = decided.value.organizationState.organizations.find(
      (entry) => entry.organizationId === business.ownerId,
    );
    expect(organization).toBeDefined();
    if (!organization) return;

    const businessCashId = `account.business.${business.businessId}.cash`;
    const suspended = executeFactionBusinessCommand(
      decided.value,
      {
        type: "setBusinessOpen",
        businessId: business.businessId,
        isOpen: false,
        requestId: "test:rival:insolvency:suspend",
      },
      organization.organizationId,
    );
    expect(suspended.ok).toBe(true);
    if (!suspended.ok) throw new Error(suspended.error.message);
    const treasuryBalance =
      suspended.value.accounts[organization.treasuryAccountId]!.balanceCents;
    const businessCashBalance =
      suspended.value.accounts[businessCashId]!.balanceCents;
    const withdrawn = recordLedgerTransaction(suspended.value, {
      requestId: "test:rival:insolvency:drain",
      minute: decided.value.clockMinute,
      cause: "business_funding",
      postings: [
        {
          accountId: organization.treasuryAccountId,
          deltaCents: -(treasuryBalance - 100_000),
        },
        { accountId: businessCashId, deltaCents: -businessCashBalance },
        {
          accountId: "account.external.rival_capital",
          deltaCents: treasuryBalance - 100_000 + businessCashBalance,
        },
      ],
    });
    expect(withdrawn.ok).toBe(true);
    if (!withdrawn.ok) throw new Error(withdrawn.error.message);

    const result = advance(withdrawn.value, 15 * 1_440);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.ok).toBe(true);
    const insolventFaction = result.value.rivalEconomyState.factions.find(
      (faction) => faction.organizationId === business.ownerId,
    );
    expect(insolventFaction?.status).toBe("insolvent");
    expect(
      result.value.businessState.businesses.find(
        (entry) => entry.businessId === business.businessId,
      )?.status,
    ).toBe("closed");
    expect(validateState(result.value).ok).toBe(true);
  });

  it("does not allow faction business cash to be withdrawn as player cash", () => {
    const advanced = advance(initial(1986), 360);
    expect(advanced.ok).toBe(true);
    if (!advanced.ok) throw new Error(advanced.error.message);
    const business = advanced.value.businessState.businesses.find(
      (entry) => entry.status === "active",
    );
    expect(business).toBeDefined();
    if (!business) return;
    const organization = advanced.value.organizationState.organizations.find(
      (entry) => entry.organizationId === business.ownerId,
    );
    expect(organization).toBeDefined();
    if (!organization) return;

    const before =
      advanced.value.accounts[`account.business.${business.businessId}.cash`]!
        .balanceCents;
    const result = executeFactionBusinessCommand(
      advanced.value,
      {
        type: "withdrawBusinessFunds",
        businessId: business.businessId,
        amountCents: 1,
        requestId: "test:faction-business:player-withdrawal",
      },
      organization.organizationId,
    );
    expect(result).toMatchObject({
      ok: false,
      error: { code: "INVALID_OPERATION" },
    });
    expect(
      advanced.value.accounts[`account.business.${business.businessId}.cash`]
        ?.balanceCents,
    ).toBe(before);
    expect(validateState(advanced.value).ok).toBe(true);
  });
});
