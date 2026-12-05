import { describe, expect, it } from "vitest";
import { createEnvelope, decodeSave } from "../../src/persistence/save";
import { FALLBACK_OFFER_ID } from "../../src/engine/personal";
import {
  advance,
  createInitialState,
  execute,
  validateState,
} from "../../src/engine";
import type { GameState } from "../../src/engine";

function apply(
  state: GameState,
  command: Parameters<typeof execute>[1],
): GameState {
  const result = execute(state, command);
  if (!result.ok)
    throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}

describe("M06 business progression and save integration", () => {
  it("earns, leases, establishes, trades and preserves the result after save reload", () => {
    const initial = createInitialState({
      seed: 1986,
      startingCashCents: 100_000,
      playerName: "Business Owner",
      difficulty: "standard",
    });
    expect(initial.ok).toBe(true);
    if (!initial.ok) return;
    let state = apply(initial.value, {
      type: "startJob",
      requestId: "integration:starter-job",
      offerId: FALLBACK_OFFER_ID,
    });
    const worked = advance(state, 15);
    expect(worked.ok).toBe(true);
    if (!worked.ok) return;
    state = apply(worked.value, {
      type: "leaseProperty",
      requestId: "integration:lease-stall",
      propertyId: "property.southside-market-stall",
    });
    state = apply(state, {
      type: "establishBusiness",
      requestId: "integration:establish-stall",
      propertyId: "property.southside-market-stall",
      definitionId: "business.trading-stall",
    });
    const businessId = state.businessState.businesses[0]!.businessId;
    state = apply(state, {
      type: "fundBusiness",
      requestId: "integration:fund-stall",
      businessId,
      amountCents: 40_000,
    });
    state = apply(state, {
      type: "purchaseBusinessSupply",
      requestId: "integration:buy-stock",
      businessId,
      units: 20,
    });
    const traded = advance(state, 620);
    expect(traded.ok).toBe(true);
    if (!traded.ok) return;
    state = traded.value;

    const envelope = createEnvelope({
      profileId: "m06-business",
      profileName: "Business Owner",
      wallNowMs: 1_000_000,
      difficulty: "standard",
      clock: {
        lastCreditedWallMs: 1_000_000,
        remainderMs: 0,
        gameMinuteMs: 5_000,
      },
      gameState: state,
    });
    const reloaded = decodeSave(JSON.stringify(envelope));
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;
    const business = reloaded.value.gameState.businessState.businesses.find(
      (entry) => entry.businessId === businessId,
    )!;
    expect(business.customersServed).toBe(16);
    expect(business.revenueCents).toBe(10_400);
    expect(business.stockUnits).toBe(4);
    expect(validateState(reloaded.value.gameState).ok).toBe(true);

    const afterReload = advance(reloaded.value.gameState, 620);
    expect(afterReload.ok).toBe(true);
    if (!afterReload.ok) return;
    expect(
      afterReload.value.businessState.businesses.find(
        (entry) => entry.businessId === businessId,
      )?.revenueCents,
    ).toBe(10_400);
  });
});
