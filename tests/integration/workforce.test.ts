import { describe, expect, it } from "vitest";
import {
  advance,
  createInitialState,
  execute,
  validateState,
} from "../../src/engine";
import { createEnvelope, decodeSave } from "../../src/persistence/save";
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

describe("M07 persisted logistics completion", () => {
  it("completes a reserved delivery after save reload and virtual offline time exactly once", () => {
    const created = createInitialState({
      seed: 86,
      startingCashCents: 1_000_000,
      playerName: "Logistics Test",
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    let state = apply(created.value, {
      type: "leaseProperty",
      requestId: "integration:lease",
      propertyId: "property.southside-market-stall",
    });
    state = apply(state, {
      type: "establishBusiness",
      requestId: "integration:business",
      propertyId: "property.southside-market-stall",
      definitionId: "business.trading-stall",
    });
    const businessId = state.businessState.businesses[0]!.businessId;
    state = apply(state, {
      type: "fundBusiness",
      requestId: "integration:fund",
      businessId,
      amountCents: 50_000,
    });
    state = apply(state, {
      type: "startSupplyRun",
      requestId: "integration:run",
      businessId,
      units: 10,
      method: "external",
    });
    const operation = state.workforceState.operations[0]!;
    const envelope = createEnvelope({
      profileId: "m07-logistics",
      profileName: "Logistics Test",
      wallNowMs: 1_000_000,
      difficulty: "standard",
      clock: {
        lastCreditedWallMs: 1_000_000,
        remainderMs: 0,
        gameMinuteMs: 5_000,
      },
      gameState: state,
    });
    const loaded = decodeSave(JSON.stringify(envelope));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const resumed = advance(loaded.value.gameState, operation.dueMinute);
    expect(resumed.ok).toBe(true);
    if (!resumed.ok) return;
    const completed = resumed.value.workforceState.operations.find(
      (entry) => entry.operationId === operation.operationId,
    )!;
    expect(completed.status).toBe("completed");
    expect(
      resumed.value.appliedRequestIds.filter(
        (id) => id === `settlement:${operation.operationId}`,
      ),
    ).toHaveLength(1);
    expect(validateState(resumed.value).ok).toBe(true);
  });
});
