import { describe, expect, it } from "vitest";
import {
  EVENT_DEFINITIONS,
  validateEventContent,
} from "../../src/content/events";
import {
  advance,
  canonicalState,
  createInitialState,
  execute,
  validateState,
} from "../../src/engine";
import type {
  EventInstance,
  GameDifficulty,
  GameState,
} from "../../src/engine";

function initial(
  seed = 1986,
  difficulty: GameDifficulty = "standard",
  cash = 2_000_000,
): GameState {
  const result = createInitialState({
    seed,
    difficulty,
    startingCashCents: cash,
  });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function withPendingEvent(
  state: GameState,
  options: Partial<EventInstance> = {},
): GameState {
  const event: EventInstance = {
    eventId: "event-test-1",
    definitionId: "event.police.interview",
    targetType: "player",
    targetId: state.playerId,
    createdMinute: state.clockMinute,
    dueMinute: null,
    status: "pending",
    selectedChoiceId: null,
    settlementId: null,
    chainDepth: 0,
    deferredOffline: false,
    ...options,
  };
  return {
    ...state,
    eventSystem: {
      ...state.eventSystem,
      events: [...state.eventSystem.events, event],
    },
  };
}

function findOfflineEvent(
  difficulty: GameDifficulty,
  predicate: (event: EventInstance) => boolean,
): GameState {
  for (let seed = 1; seed <= 500; seed += 1) {
    const result = advance(initial(seed, difficulty), 720, { offline: true });
    if (result.ok && result.value.eventSystem.events.some(predicate))
      return result.value;
  }
  throw new Error(`No matching deterministic offline event for ${difficulty}.`);
}

describe("M08 events, police pressure and offline decisions", () => {
  it("provides 25 validated declarative events and applies a decision exactly once", () => {
    expect(EVENT_DEFINITIONS.length).toBeGreaterThanOrEqual(25);
    expect(validateEventContent()).toEqual([]);
    expect(
      EVENT_DEFINITIONS.find(
        (event) => event.id === "event.corruption.encounter",
      )?.choices[0]?.label,
    ).toBe("Pay a fictional influence cost");
    const state = withPendingEvent(initial());
    const command = {
      type: "resolveEvent" as const,
      requestId: "event:resolve:1",
      eventId: "event-test-1",
      choiceId: "respond",
    };
    const resolved = execute(state, command);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(
      resolved.value.eventSystem.events.find(
        (event) => event.eventId === command.eventId,
      )?.status,
    ).toBe("resolved");
    expect(
      resolved.value.eventSystem.events.find(
        (event) => event.eventId === command.eventId,
      )?.selectedChoiceId,
    ).toBe("respond");
    expect(resolved.value.accounts["account.player.cash"]!.balanceCents).toBe(
      1_997_500,
    );
    expect(execute(resolved.value, command)).toMatchObject({
      ok: false,
      error: { code: "DUPLICATE_REQUEST" },
    });
    expect(validateState(resolved.value).ok).toBe(true);
  });

  it("rejects an unaffordable event choice atomically and permits the no-cost option", () => {
    const state = withPendingEvent(initial(12, "standard", 0));
    const before = canonicalState(state);
    const rejected = execute(state, {
      type: "resolveEvent",
      requestId: "event:poor:respond",
      eventId: "event-test-1",
      choiceId: "respond",
    });
    expect(rejected).toMatchObject({
      ok: false,
      error: { code: "INSUFFICIENT_FUNDS" },
    });
    expect(canonicalState(state)).toBe(before);
    const accepted = execute(state, {
      type: "resolveEvent",
      requestId: "event:poor:decline",
      eventId: "event-test-1",
      choiceId: "decline",
    });
    expect(accepted.ok).toBe(true);
  });

  it("cancels an event cleanly when its target disappears", () => {
    const state = withPendingEvent(initial(), { targetId: "removed-player" });
    const result = execute(state, {
      type: "resolveEvent",
      requestId: "event:missing-target",
      eventId: "event-test-1",
      choiceId: "respond",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.eventSystem.events[0]).toMatchObject({
      status: "cancelled",
      selectedChoiceId: null,
    });
    expect(validateState(result.value).ok).toBe(true);
  });

  it("ends a temporary business closure while the city clock keeps advancing", () => {
    let state = initial();
    const start = advance(state, 540);
    if (!start.ok) throw new Error(start.error.message);
    state = start.value;
    const applyBusinessCommand = (
      command: Record<string, unknown>,
      requestId: string,
    ) => {
      const result = execute(state, {
        ...command,
        requestId,
      } as Parameters<typeof execute>[1]);
      if (!result.ok) throw new Error(result.error.message);
      state = result.value;
    };
    applyBusinessCommand(
      { type: "leaseProperty", propertyId: "property.southside-market-stall" },
      "closure:lease-one",
    );
    applyBusinessCommand(
      {
        type: "establishBusiness",
        propertyId: "property.southside-market-stall",
        definitionId: "business.trading-stall",
      },
      "closure:establish-one",
    );
    const business = state.businessState.businesses[0]!;
    applyBusinessCommand(
      { type: "leaseProperty", propertyId: "property.west-end-service-shop" },
      "closure:lease-two",
    );
    applyBusinessCommand(
      {
        type: "establishBusiness",
        propertyId: "property.west-end-service-shop",
        definitionId: "business.laundromat",
      },
      "closure:establish-two",
    );
    const unaffected = state.businessState.businesses[1]!;
    applyBusinessCommand(
      {
        type: "fundBusiness",
        businessId: unaffected.businessId,
        amountCents: 100_000,
      },
      "closure:fund-two",
    );
    applyBusinessCommand(
      {
        type: "purchaseBusinessSupply",
        businessId: unaffected.businessId,
        units: 20,
      },
      "closure:stock-two",
    );
    const eventState = withPendingEvent(state, {
      eventId: "event-test-closure",
      definitionId: "event.police.inspection",
      targetType: "business",
      targetId: business.businessId,
      createdMinute: 540,
    });
    const resolved = execute(eventState, {
      type: "resolveEvent",
      requestId: "event:closure",
      eventId: "event-test-closure",
      choiceId: "decline",
    });
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.value.businessState.businesses[0]!.isOpen).toBe(false);
    const recovered = advance(resolved.value, 900);
    expect(recovered.ok).toBe(true);
    if (!recovered.ok) return;
    expect(recovered.value.clockMinute).toBe(900);
    expect(recovered.value.businessState.businesses[0]!.isOpen).toBe(true);
    expect(
      recovered.value.businessState.businesses[1]!.customersServed,
    ).toBeGreaterThan(0);
    expect(recovered.value.eventSystem.closures[0]!.status).toBe("ended");
    expect(validateState(recovered.value).ok).toBe(true);
  });

  it("bounds event chains and does not reroll or replay a resolved decision", () => {
    const state = withPendingEvent(initial(), { chainDepth: 3 });
    const result = execute(state, {
      type: "resolveEvent",
      requestId: "event:chain:limit",
      eventId: "event-test-1",
      choiceId: "decline",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.eventSystem.events).toHaveLength(1);
    expect(result.value.rng).toEqual(state.rng);
  });

  it("applies cooldowns to chained events as well as daily rolls", () => {
    const state = withPendingEvent(initial());
    const result = execute(state, {
      type: "resolveEvent",
      requestId: "event:chain:cooldown",
      eventId: "event-test-1",
      choiceId: "decline",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const chained = result.value.eventSystem.events.find(
      (event) => event.definitionId === "event.legal.request",
    );
    expect(chained).toMatchObject({ status: "pending", chainDepth: 1 });
    expect(
      result.value.eventSystem.cooldowns[
        `event.legal.request:${state.playerId}`
      ],
    ).toBe(0);
  });

  it("rejects an invalid investigation response without applying it", () => {
    const state = withPendingEvent(initial());
    const created = execute(state, {
      type: "resolveEvent",
      requestId: "event:case:create",
      eventId: "event-test-1",
      choiceId: "decline",
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const before = canonicalState(created.value);
    const rejected = execute(created.value, {
      type: "resolveInvestigation",
      requestId: "event:case:invalid",
      caseId: created.value.eventSystem.investigations[0]!.caseId,
      choice: "invalid" as "cooperate",
    });
    expect(rejected).toMatchObject({
      ok: false,
      error: { code: "INVALID_OPERATION" },
    });
    expect(canonicalState(created.value)).toBe(before);
  });

  it("auto-settles routine offline notices and defers critical Casual/Standard choices", () => {
    const routine = findOfflineEvent(
      "standard",
      (event) =>
        event.status === "resolved" &&
        !EVENT_DEFINITIONS.find((def) => def.id === event.definitionId)!
          .critical,
    );
    expect(
      routine.eventSystem.events.some(
        (event) => event.status === "resolved" && event.settlementId !== null,
      ),
    ).toBe(true);
    for (const difficulty of ["casual", "standard"] as const) {
      const state = findOfflineEvent(
        difficulty,
        (event) => event.status === "pending" && event.deferredOffline,
      );
      expect(
        state.eventSystem.events.some(
          (event) => event.status === "pending" && event.deferredOffline,
        ),
      ).toBe(true);
    }
  });

  it("sets Ruthless deadlines and defaults Hardcore critical notices without stopping recurrence", () => {
    const ruthless = findOfflineEvent(
      "ruthless",
      (event) => event.status === "pending" && event.dueMinute !== null,
    );
    const timed = ruthless.eventSystem.events.find(
      (event) => event.status === "pending",
    )!;
    expect(
      ruthless.scheduledTasks.some(
        (task) =>
          task.kind === "event_deadline" &&
          task.eventId === timed.eventId &&
          task.dueMinute === timed.dueMinute,
      ),
    ).toBe(true);
    const hardcore = findOfflineEvent(
      "hardcore",
      (event) =>
        event.status === "resolved" &&
        EVENT_DEFINITIONS.find((def) => def.id === event.definitionId)!
          .critical,
    );
    expect(
      hardcore.eventSystem.events.some(
        (event) =>
          event.status === "resolved" &&
          EVENT_DEFINITIONS.find((def) => def.id === event.definitionId)!
            .critical,
      ),
    ).toBe(true);
    expect(
      hardcore.scheduledTasks.filter((task) => task.kind === "event_check"),
    ).toHaveLength(1);
  });

  it("keeps heat bounded, recovers it, and continues city time after local event pressure", () => {
    const state = initial();
    const heated = {
      ...state,
      eventSystem: { ...state.eventSystem, playerHeat: 100 },
    };
    const result = advance(heated, 1_440);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.eventSystem.playerHeat).toBeLessThan(100);
    expect(result.value.eventSystem.playerHeat).toBeGreaterThanOrEqual(0);
    expect(result.value.clockMinute).toBe(1_440);
    expect(validateState(result.value).ok).toBe(true);
  });

  it("clamps event heat at its maximum and opens one investigation at threshold", () => {
    const base = initial();
    const state = withPendingEvent(base, {
      definitionId: "event.corruption.encounter",
    });
    state.eventSystem.playerHeat = 95;
    const result = execute(state, {
      type: "resolveEvent",
      requestId: "event:heat:cap",
      eventId: "event-test-1",
      choiceId: "decline",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.eventSystem.playerHeat).toBe(100);
    expect(
      result.value.eventSystem.investigations.filter(
        (record) => record.status === "active",
      ),
    ).toHaveLength(1);
    expect(validateState(result.value).ok).toBe(true);
  });
});
