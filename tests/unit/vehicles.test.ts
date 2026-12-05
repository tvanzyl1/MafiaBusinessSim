import { describe, expect, it } from "vitest";
import { createInitialState, execute, validateState } from "../../src/engine";
import type { GameState } from "../../src/engine";

function initial(): GameState {
  const result = createInitialState({
    seed: 4141,
    startingCashCents: 5_000_000,
  });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function command(state: GameState, data: Record<string, unknown>): GameState {
  const result = execute(state, {
    ...data,
    requestId: `vehicle-test:${state.revision}:${String(data.type)}`,
  } as Parameters<typeof execute>[1]);
  if (!result.ok)
    throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}

describe("M14 box truck upgrade", () => {
  it("purchases the box truck and books its one-time cargo upgrade", () => {
    let state = command(initial(), {
      type: "purchaseVehicle",
      vehicleDefinitionId: "vehicle.box-truck",
    });
    const vehicle = state.personal.vehicles[0]!;
    expect(vehicle.cargoCapacityUnits).toBe(16);
    state = command(state, {
      type: "upgradeVehicle",
      vehicleId: vehicle.vehicleId,
    });
    expect(state.personal.vehicles[0]).toMatchObject({
      cargoCapacityUnits: 20,
      upgradeLevel: 1,
    });
    expect(state.accounts["account.asset.vehicles"]!.balanceCents).toBe(
      1_800_000,
    );
    expect(
      state.journal.filter((entry) => entry.cause === "vehicle_upgrade"),
    ).toHaveLength(1);
    const secondUpgrade = execute(state, {
      type: "upgradeVehicle",
      requestId: "vehicle-test:second-upgrade",
      vehicleId: vehicle.vehicleId,
    });
    expect(secondUpgrade).toMatchObject({ ok: false });
    expect(validateState(state).ok).toBe(true);
  });
});
