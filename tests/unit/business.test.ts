import { describe, expect, it } from "vitest";
import {
  BUSINESS_DEFINITIONS,
  validateBusinessContent,
} from "../../src/content/business";
import {
  advance,
  createInitialState,
  execute,
  validateState,
} from "../../src/engine";
import { executeBusinessCommand } from "../../src/engine/businesses";
import type { GameState } from "../../src/engine";

function initial(cash = 5_000_000): GameState {
  const result = createInitialState({
    seed: 1986,
    startingCashCents: cash,
    playerName: "Business Owner",
  });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function command(state: GameState, data: Record<string, unknown>): GameState {
  const result = execute(state, {
    ...data,
    requestId: `test:${state.revision}:${String(data.type)}`,
  } as Parameters<typeof execute>[1]);
  if (!result.ok)
    throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}

function leasedStall(): { state: GameState; businessId: string } {
  let state = command(initial(), {
    type: "leaseProperty",
    propertyId: "property.southside-market-stall",
  });
  state = command(state, {
    type: "establishBusiness",
    propertyId: "property.southside-market-stall",
    definitionId: "business.trading-stall",
  });
  const businessId = state.businessState.businesses[0]!.businessId;
  state = command(state, {
    type: "fundBusiness",
    businessId,
    amountCents: 100_000,
  });
  state = command(state, {
    type: "purchaseBusinessSupply",
    businessId,
    units: 20,
  });
  return { state, businessId };
}

describe("M06 business lifecycle and trade", () => {
  it("assigns readable default trading names and accepts validated renames", () => {
    const { state, businessId } = leasedStall();
    expect(state.businessState.businesses[0]?.name).toBe(
      "Trading Stall · Southside Market Stall",
    );
    const renamed = execute(state, {
      type: "renameBusiness",
      requestId: "rename:valid",
      businessId,
      name: "  Neon Suds  ",
    });
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    expect(renamed.value.businessState.businesses[0]?.name).toBe("Neon Suds");
    expect(validateState(renamed.value).ok).toBe(true);
  });

  it("rejects invalid or unavailable business renames atomically", () => {
    const { state, businessId } = leasedStall();
    for (const [index, name] of ["", "   ", "x".repeat(41)].entries()) {
      const rejected = execute(state, {
        type: "renameBusiness",
        requestId: `rename:invalid:${index}`,
        businessId,
        name,
      });
      expect(rejected.ok).toBe(false);
      expect(rejected).toMatchObject({
        ok: false,
        error: { code: "INVALID_BUSINESS" },
      });
      expect(state.businessState.businesses[0]?.name).toBe(
        "Trading Stall · Southside Market Stall",
      );
    }
    const missing = execute(state, {
      type: "renameBusiness",
      requestId: "rename:missing",
      businessId: "business-999999",
      name: "Missing",
    });
    expect(missing.ok).toBe(false);
    expect(missing.ok ? missing.value : state).toEqual(state);
  });

  it("validates the available business definitions", () => {
    expect(BUSINESS_DEFINITIONS.map(({ id }) => id)).toEqual([
      "business.trading-stall",
      "business.laundromat",
      "business.pawn-shop",
      "business.garage",
      "business.bar",
    ]);
    expect(validateBusinessContent()).toEqual([]);
  });

  it("operates a bar through midnight and into its next-day closing hour", () => {
    let state = initial(10_000_000);
    const tenanted = advance(state, 10 * 1_440);
    expect(tenanted.ok).toBe(true);
    if (!tenanted.ok) return;
    state = tenanted.value;
    state = command(state, {
      type: "buyProperty",
      propertyId: "property.west-end-tenanted-arcade",
    });
    state = command(state, {
      type: "establishBusiness",
      propertyId: "property.west-end-tenanted-arcade",
      definitionId: "business.bar",
    });
    const businessId = state.businessState.businesses.at(-1)!.businessId;
    state = command(state, {
      type: "fundBusiness",
      businessId,
      amountCents: 100_000,
    });
    state = command(state, {
      type: "purchaseBusinessSupply",
      businessId,
      units: 150,
    });
    const lateEvening = advance(state, 10 * 1_440 + 18 * 60);
    expect(lateEvening.ok).toBe(true);
    if (!lateEvening.ok) return;
    const afterNight = advance(lateEvening.value, 11 * 1_440 + 3 * 60);
    expect(afterNight.ok).toBe(true);
    if (!afterNight.ok) return;
    const bar = afterNight.value.businessState.businesses.find(
      (entry) => entry.businessId === businessId,
    )!;
    expect(bar.customersServed).toBeGreaterThan(12);
    expect(bar.stockUnits).toBeLessThan(150);
    expect(validateState(afterNight.value).ok).toBe(true);
  });

  it("leases, fits out, funds and trades within hourly demand and available stock", () => {
    const { state: prepared, businessId } = leasedStall();
    const advanced = advance(prepared, 9 * 60);
    expect(advanced.ok).toBe(true);
    if (!advanced.ok) return;
    const state = advanced.value;
    const business = state.businessState.businesses.find(
      (entry) => entry.businessId === businessId,
    )!;
    expect(business.customersServed).toBe(8);
    expect(business.stockUnits).toBe(12);
    expect(business.revenueCents).toBe(5_200);
    expect(business.costOfGoodsCents).toBe(1_600);
    expect(business.operatingCostCents).toBe(900);
    expect(
      state.accounts[`account.business.${businessId}.cash`]!.balanceCents,
    ).toBe(100_300);
    expect(validateState(state).ok).toBe(true);
  });

  it("withdraws available business cash to personal cash as a transfer", () => {
    const { state: prepared, businessId } = leasedStall();
    const personalBefore =
      prepared.accounts["account.player.cash"]!.balanceCents;
    const businessBefore =
      prepared.accounts[`account.business.${businessId}.cash`]!.balanceCents;
    const business = prepared.businessState.businesses.find(
      (entry) => entry.businessId === businessId,
    )!;
    const result = execute(prepared, {
      type: "withdrawBusinessFunds",
      businessId,
      amountCents: 25_000,
      requestId: "test:business-withdrawal",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.accounts["account.player.cash"]!.balanceCents).toBe(
      personalBefore + 25_000,
    );
    expect(
      result.value.accounts[`account.business.${businessId}.cash`]!
        .balanceCents,
    ).toBe(businessBefore - 25_000);
    expect(result.value.journal.at(-1)).toMatchObject({
      cause: "business_owner_withdrawal",
      requestId: "test:business-withdrawal",
      postings: [
        {
          accountId: `account.business.${businessId}.cash`,
          deltaCents: -25_000,
        },
        { accountId: "account.player.cash", deltaCents: 25_000 },
      ],
    });
    expect(
      result.value.journal
        .at(-1)!
        .postings.reduce((total, posting) => total + posting.deltaCents, 0),
    ).toBe(0);
    expect(
      result.value.businessState.businesses.find(
        (entry) => entry.businessId === businessId,
      ),
    ).toEqual(business);
    expect(validateState(result.value).ok).toBe(true);

    const duplicate = execute(result.value, {
      type: "withdrawBusinessFunds",
      businessId,
      amountCents: 25_000,
      requestId: "test:business-withdrawal",
    });
    expect(duplicate).toMatchObject({
      ok: false,
      error: { code: "DUPLICATE_REQUEST" },
    });
  });

  it("rejects invalid and unaffordable business withdrawals atomically", () => {
    const { state, businessId } = leasedStall();
    const businessCashBefore =
      state.accounts[`account.business.${businessId}.cash`]!.balanceCents;
    const amounts = [0, -1, 100_001, Number.MAX_SAFE_INTEGER + 1];
    for (const [index, amountCents] of amounts.entries()) {
      const requestId = `test:bad-business-withdrawal:${index}`;
      const result = execute(state, {
        type: "withdrawBusinessFunds",
        businessId,
        amountCents,
        requestId,
      });
      expect(result.ok).toBe(false);
      expect(
        state.accounts[`account.business.${businessId}.cash`]!.balanceCents,
      ).toBe(businessCashBefore);
      expect(state.journal.at(-1)?.requestId).not.toBe(requestId);
      expect(validateState(state).ok).toBe(true);
    }

    const businessCashAccountId = `account.business.${businessId}.cash`;
    const missingCashAccount = {
      ...state,
      accounts: Object.fromEntries(
        Object.entries(state.accounts).filter(
          ([accountId]) => accountId !== businessCashAccountId,
        ),
      ),
    } as GameState;
    const missingAccount = executeBusinessCommand(missingCashAccount, {
      type: "withdrawBusinessFunds",
      businessId,
      amountCents: 1,
      requestId: "test:missing-business-cash-account",
    });
    expect(missingAccount).toMatchObject({
      ok: false,
      error: { code: "INVALID_ACCOUNT" },
    });

    const inactiveBusiness = {
      ...state,
      businessState: {
        ...state.businessState,
        businesses: state.businessState.businesses.map((business) =>
          business.businessId === businessId
            ? { ...business, status: "closed" as const }
            : business,
        ),
      },
    };
    const inactive = executeBusinessCommand(inactiveBusiness, {
      type: "withdrawBusinessFunds",
      businessId,
      amountCents: 1,
      requestId: "test:inactive-business-withdrawal",
    });
    expect(inactive).toMatchObject({
      ok: false,
      error: { code: "INVALID_BUSINESS" },
    });
  });

  it("rejects a withdrawal that would overflow personal cash", () => {
    const { state, businessId } = leasedStall();
    const nearOverflow = {
      ...state,
      accounts: {
        ...state.accounts,
        "account.player.cash": {
          ...state.accounts["account.player.cash"]!,
          balanceCents: Number.MAX_SAFE_INTEGER - 1,
        },
      },
    };
    const result = executeBusinessCommand(nearOverflow, {
      type: "withdrawBusinessFunds",
      businessId,
      amountCents: 2,
      requestId: "test:overflow-business-withdrawal",
    });
    expect(result).toMatchObject({
      ok: false,
      error: { code: "OVERFLOW" },
    });
    expect(nearOverflow.accounts["account.player.cash"]!.balanceCents).toBe(
      Number.MAX_SAFE_INTEGER - 1,
    );
  });

  it("settles closed-hour operating costs at midnight without generating sales", () => {
    let state = command(initial(), {
      type: "leaseProperty",
      propertyId: "property.southside-market-stall",
    });
    state = command(state, {
      type: "establishBusiness",
      propertyId: "property.southside-market-stall",
      definitionId: "business.trading-stall",
    });
    const businessId = state.businessState.businesses[0]!.businessId;
    state = command(state, {
      type: "setBusinessOpen",
      businessId,
      isOpen: false,
    });
    const advanced = advance(state, 1_440);
    expect(advanced.ok).toBe(true);
    if (!advanced.ok) return;
    const business = advanced.value.businessState.businesses[0]!;
    expect(business.revenueCents).toBe(0);
    expect(business.operatingCostCents).toBe(2_400);
    expect(business.arrearsCents).toBe(2_400);
    expect(
      advanced.value.accounts["account.player.business_arrears"]!.balanceCents,
    ).toBe(-2_400);
    expect(validateState(advanced.value).ok).toBe(true);
  });

  it("splits finite district demand across same-category businesses", () => {
    let state = initial(20_000_000);
    for (const propertyId of [
      "property.west-end-service-shop",
      "property.west-end-tenanted-arcade",
    ]) {
      state = command(state, { type: "buyProperty", propertyId });
      state = command(state, {
        type: "establishBusiness",
        propertyId,
        definitionId: "business.pawn-shop",
      });
      const businessId = state.businessState.businesses.at(-1)!.businessId;
      state = command(state, {
        type: "fundBusiness",
        businessId,
        amountCents: 100_000,
      });
      state = command(state, {
        type: "purchaseBusinessSupply",
        businessId,
        units: 12,
      });
    }
    const traded = advance(state, 600);
    expect(traded.ok).toBe(true);
    if (!traded.ok) return;
    const sales = traded.value.businessState.businesses
      .filter((business) => business.ownerId === state.playerId)
      .map((business) => business.customersServed);
    expect(sales).toEqual([4, 3]);
    expect(sales.reduce((total, customers) => total + customers, 0)).toBe(7);
    expect(validateState(traded.value).ok).toBe(true);
  });

  it("records stockout, sale and equipment write-off in the ledger", () => {
    const { state: prepared, businessId } = leasedStall();
    const trading = advance(prepared, 12 * 60);
    expect(trading.ok).toBe(true);
    if (!trading.ok) return;
    const stockedBusiness = trading.value.businessState.businesses[0]!;
    expect(stockedBusiness.customersServed).toBe(20);
    expect(stockedBusiness.stockUnits).toBe(0);
    const sold = execute(trading.value, {
      type: "sellBusiness",
      businessId,
      requestId: "test:sell",
    });
    if (!sold.ok) throw new Error(sold.error.message);
    expect(sold.ok).toBe(true);
    if (!sold.ok) return;
    expect(sold.value.businessState.businesses[0]!.status).toBe("sold");
    expect(
      sold.value.accounts["account.asset.business_equipment"]!.balanceCents,
    ).toBe(0);
    expect(
      sold.value.accounts["account.asset.business_inventory"]!.balanceCents,
    ).toBe(0);
    expect(
      sold.value.scheduledTasks.some(
        (task) =>
          task.kind === "business_hour" && task.businessId === businessId,
      ),
    ).toBe(false);
    expect(sold.value.journal.at(-1)?.cause).toBe("business_sale");
    expect(validateState(sold.value).ok).toBe(true);
  });

  it("rejects an active property sale and an underfunded supply order atomically", () => {
    const state = command(
      command(initial(200_000), {
        type: "leaseProperty",
        propertyId: "property.southside-market-stall",
      }),
      {
        type: "establishBusiness",
        propertyId: "property.southside-market-stall",
        definitionId: "business.trading-stall",
      },
    );
    const businessId = state.businessState.businesses[0]!.businessId;
    const sale = execute(state, {
      type: "sellProperty",
      propertyId: "property.southside-market-stall",
      requestId: "test:sell-property",
    });
    expect(sale).toMatchObject({
      ok: false,
      error: { code: "INVALID_PROPERTY" },
    });
    const supply = execute(state, {
      type: "purchaseBusinessSupply",
      businessId,
      units: 20,
      requestId: "test:no-business-cash",
    });
    expect(supply).toMatchObject({
      ok: false,
      error: { code: "INSUFFICIENT_FUNDS" },
    });
    expect(state.businessState.businesses[0]!.stockUnits).toBe(0);
    expect(validateState(state).ok).toBe(true);
  });

  it("auto-closes a business when its leased unit expires", () => {
    const { state: prepared, businessId } = leasedStall();
    const expired = advance(prepared, 14 * 1_440);
    if (!expired.ok) throw new Error(expired.error.message);
    expect(expired.ok).toBe(true);
    if (!expired.ok) return;
    expect(
      expired.value.businessState.businesses.find(
        (entry) => entry.businessId === businessId,
      )?.status,
    ).toBe("closed");
    expect(
      expired.value.realEstate.leases.find(
        (lease) => lease.tenantId === expired.value.playerId,
      )?.status,
    ).toBe("ended");
    expect(
      expired.value.accounts["account.asset.business_equipment"]!.balanceCents,
    ).toBe(0);
    expect(validateState(expired.value).ok).toBe(true);
  });
});
