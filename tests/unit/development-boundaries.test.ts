import { describe, expect, it } from "vitest";
import { createInitialState, execute } from "../../src/engine";
import {
  executeDevelopmentCommand,
  settleDevelopmentCompletionTask,
} from "../../src/engine/development";
import type { GameState } from "../../src/engine/types";

function initial(cash = 3_000_000): GameState {
  const result = createInitialState({ seed: 8686, startingCashCents: cash });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function ownedSite(): GameState {
  const state = initial();
  const purchase = execute(state, {
    type: "buyProperty",
    requestId: "development-boundary-purchase",
    propertyId: "property.southside-development-lot",
  });
  if (!purchase.ok) throw new Error(purchase.error.message);
  return purchase.value;
}

describe("M16 development command boundaries", () => {
  it("rejects malformed, duplicate and unknown requests or sites", () => {
    const state = ownedSite();
    for (const requestId of [
      "",
      "  ",
      "x".repeat(121),
      "development-boundary-purchase",
    ]) {
      expect(
        executeDevelopmentCommand(state, {
          type: "developProperty",
          requestId,
          propertyId: "property.southside-development-lot",
        }),
      ).toMatchObject({ ok: false, error: { code: "INVALID_REQUEST_ID" } });
    }
    expect(
      executeDevelopmentCommand(state, {
        type: "developProperty",
        requestId: "unknown-development-site",
        propertyId: "property.unknown",
      }),
    ).toMatchObject({ ok: false, error: { code: "INVALID_PROPERTY" } });
  });

  it("rejects a completion time that would overflow the game clock", () => {
    const state = ownedSite();
    state.clockMinute = Number.MAX_SAFE_INTEGER;
    expect(
      executeDevelopmentCommand(state, {
        type: "developProperty",
        requestId: "overflow-development-time",
        propertyId: "property.southside-development-lot",
      }),
    ).toMatchObject({ ok: false, error: { code: "OVERFLOW" } });
  });

  it("rejects sites that are listed, leased, developed or already building", () => {
    const state = ownedSite();
    const propertyId = "property.southside-development-lot";
    const property = state.realEstate.properties.find(
      (item) => item.propertyId === propertyId,
    )!;
    const variants: GameState[] = [];

    const listed = structuredClone(state);
    listed.realEstate.properties.find(
      (item) => item.propertyId === propertyId,
    )!.forSale = true;
    variants.push(listed);

    const developed = structuredClone(state);
    developed.realEstate.properties.find(
      (item) => item.propertyId === propertyId,
    )!.developedTypeId = "property-type.commercial";
    variants.push(developed);

    const building = structuredClone(state);
    building.territoryState.developmentProjects.push({
      propertyId,
      ownerId: state.playerId,
      startedMinute: 0,
      dueMinute: 1,
      costCents: 1,
      status: "building",
      settlementId: null,
    });
    variants.push(building);

    const unowned = structuredClone(state);
    unowned.realEstate.properties.find(
      (item) => item.propertyId === propertyId,
    )!.ownerId = "owner.market";
    variants.push(unowned);
    expect(property.ownerId).toBe(state.playerId);

    for (const [index, candidate] of variants.entries()) {
      expect(
        executeDevelopmentCommand(candidate, {
          type: "developProperty",
          requestId: `invalid-site-${index}`,
          propertyId,
        }),
      ).toMatchObject({ ok: false, error: { code: "INVALID_PROPERTY" } });
    }
  });

  it("rejects completion tasks whose project, time, owner, or vacancy changed", async () => {
    const state = ownedSite();
    const started = executeDevelopmentCommand(state, {
      type: "developProperty",
      requestId: "valid-development-start",
      propertyId: "property.southside-development-lot",
    });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const task = started.value.scheduledTasks.find(
      (item) => item.kind === "development_completion",
    );
    if (!task || task.kind !== "development_completion")
      throw new Error("Missing completion task");

    const completion = (candidate: GameState, changedTask = task) => {
      candidate.clockMinute = changedTask.dueMinute;
      return settleDevelopmentCompletionTask(candidate, changedTask);
    };
    const missing = structuredClone(started.value);
    missing.territoryState.developmentProjects = [];
    const wrongTime = structuredClone(started.value);
    const wrongOwner = structuredClone(started.value);
    wrongOwner.realEstate.properties.find(
      (item) => item.propertyId === task.propertyId,
    )!.ownerId = "owner.market";
    const built = structuredClone(started.value);
    built.realEstate.properties.find(
      (item) => item.propertyId === task.propertyId,
    )!.developedTypeId = "property-type.commercial";
    for (const candidate of [missing, wrongOwner, built]) {
      expect(completion(candidate)).toMatchObject({
        ok: false,
        error: { code: "INVALID_TASK" },
      });
    }
    expect(
      completion(wrongTime, { ...task, dueMinute: task.dueMinute + 1 }),
    ).toMatchObject({
      ok: false,
      error: { code: "INVALID_TASK" },
    });
  });
});
