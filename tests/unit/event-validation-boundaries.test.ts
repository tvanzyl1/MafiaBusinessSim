import { describe, expect, it } from "vitest";
import {
  EVENT_DEFINITIONS,
  MAX_EVENT_HISTORY,
  MAX_HEAT,
  MAX_NEWS_HISTORY,
  MAX_PENDING_EVENTS,
} from "../../src/content/events";
import { createInitialState } from "../../src/engine";
import {
  executeEventCommand,
  validateEventSystem,
} from "../../src/engine/events";
import type { EventInstance, GameState } from "../../src/engine/types";

function initial(): GameState {
  const result = createInitialState({ seed: 5501, startingCashCents: 100_000 });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function pendingEvent(): EventInstance {
  const definition = EVENT_DEFINITIONS[0]!;
  return {
    eventId: "coverage-event",
    definitionId: definition.id,
    targetType: definition.targetType,
    targetId: definition.targetType === "player" ? "person-000001" : "target",
    createdMinute: 0,
    dueMinute: null,
    status: "pending",
    selectedChoiceId: null,
    settlementId: null,
    chainDepth: 0,
    deferredOffline: false,
  };
}

describe("M16 event state validation boundaries", () => {
  it("rejects missing collections, invalid heat and invalid scheduler tasks", () => {
    const definition = EVENT_DEFINITIONS[0]!;
    const invalidators: Array<(state: GameState) => void> = [
      (state) =>
        (state.eventSystem = null as unknown as GameState["eventSystem"]),
      (state) =>
        (state.eventSystem.events =
          null as unknown as GameState["eventSystem"]["events"]),
      (state) =>
        (state.eventSystem.news =
          null as unknown as GameState["eventSystem"]["news"]),
      (state) =>
        (state.eventSystem.investigations =
          null as unknown as GameState["eventSystem"]["investigations"]),
      (state) =>
        (state.eventSystem.closures =
          null as unknown as GameState["eventSystem"]["closures"]),
      (state) =>
        (state.eventSystem.suspendedTargetIds = null as unknown as string[]),
      (state) =>
        (state.eventSystem.events = Array.from(
          { length: MAX_EVENT_HISTORY + 1 },
          () => pendingEvent(),
        )),
      (state) =>
        (state.eventSystem.events = Array.from(
          { length: MAX_PENDING_EVENTS + 1 },
          () => pendingEvent(),
        ).map((event, i) => ({ ...event, eventId: `event-${i}` }))),
      (state) =>
        (state.eventSystem.news = Array.from(
          { length: MAX_NEWS_HISTORY + 1 },
          () => ({
            newsId: "news",
            minute: 0,
            headline: "News",
            body: "Body",
            eventId: null,
          }),
        )),
      (state) => (state.eventSystem.playerHeat = Number.NaN),
      (state) => (state.eventSystem.playerHeat = -1),
      (state) => (state.eventSystem.playerHeat = MAX_HEAT + 1),
      (state) => (state.eventSystem.nextEventNumber = 0),
      (state) => (state.eventSystem.nextCaseNumber = Number.NaN),
      (state) =>
        (state.scheduledTasks = state.scheduledTasks.filter(
          (task) => task.kind !== "event_check",
        )),
      (state) =>
        (state.scheduledTasks = state.scheduledTasks.filter(
          (task) => task.kind !== "heat_recovery",
        )),
      (state) => {
        const task = state.scheduledTasks.find(
          (entry) => entry.kind === "event_check",
        )!;
        task.dueMinute = state.clockMinute;
      },
    ];
    for (const invalidate of invalidators) {
      const state = initial();
      invalidate(state);
      expect(validateEventSystem(state)).toBe(false);
    }

    const invalidRecords: Array<(state: GameState) => void> = [
      (state) =>
        state.eventSystem.investigations.push({
          caseId: "case",
          targetType: "player",
          targetId: "id",
          openedMinute: -1,
          severity: 1,
          status: "active",
        }),
      (state) =>
        state.eventSystem.investigations.push({
          caseId: "case",
          targetType: "unknown" as "player",
          targetId: "id",
          openedMinute: 0,
          severity: 1,
          status: "active",
        }),
      (state) =>
        state.eventSystem.investigations.push({
          caseId: "case",
          targetType: "player",
          targetId: "id",
          openedMinute: 0,
          severity: 1,
          status: "unknown" as "active",
        }),
      (state) =>
        state.eventSystem.investigations.push(
          {
            caseId: "case",
            targetType: "player",
            targetId: "id",
            openedMinute: 0,
            severity: 1,
            status: "active",
          },
          {
            caseId: "case",
            targetType: "player",
            targetId: "id",
            openedMinute: 0,
            severity: 1,
            status: "active",
          },
        ),
      (state) => state.eventSystem.suspendedTargetIds.push("business.missing"),
      (state) =>
        state.eventSystem.news.push({
          newsId: "bad",
          minute: 0,
          headline: "Headline",
          body: " ",
          eventId: null,
        }),
    ];
    for (const invalidate of invalidRecords) {
      const state = initial();
      invalidate(state);
      expect(validateEventSystem(state)).toBe(false);
    }

    for (const makeInvalid of [
      (event: EventInstance) => {
        event.status = "resolved";
        event.settlementId = `settlement:${event.eventId}`;
        event.selectedChoiceId = "missing-choice";
      },
      (event: EventInstance) => {
        event.status = "cancelled";
        event.settlementId = `settlement:${event.eventId}`;
        event.selectedChoiceId = "unexpected-choice";
      },
    ]) {
      const state = initial();
      const event = pendingEvent();
      makeInvalid(event);
      state.eventSystem.events.push(event);
      state.appliedRequestIds.push(event.settlementId!);
      expect(validateEventSystem(state)).toBe(false);
    }

    const invalidDeadline = initial();
    const noTask = pendingEvent();
    noTask.dueMinute = 60;
    invalidDeadline.eventSystem.events.push(noTask);
    expect(validateEventSystem(invalidDeadline)).toBe(false);

    const expiredDeadline = initial();
    const expired = pendingEvent();
    expired.dueMinute = 0;
    expiredDeadline.eventSystem.events.push(expired);
    expect(validateEventSystem(expiredDeadline)).toBe(false);

    const duplicateEvents = initial();
    duplicateEvents.eventSystem.events.push(pendingEvent(), pendingEvent());
    expect(validateEventSystem(duplicateEvents)).toBe(false);

    const badSettlement = initial();
    const resolved = pendingEvent();
    resolved.status = "resolved";
    resolved.settlementId = "wrong-settlement-id";
    resolved.selectedChoiceId = definition.choices[0]!.id;
    badSettlement.eventSystem.events.push(resolved);
    expect(validateEventSystem(badSettlement)).toBe(false);

    const validHistory = initial();
    validHistory.eventSystem.cooldowns[`${definition.id}:target`] = 0;
    validHistory.eventSystem.investigations.push({
      caseId: "valid-case",
      targetType: "player",
      targetId: "person-000001",
      openedMinute: 0,
      severity: 2,
      status: "active",
    });
    expect(validateEventSystem(validHistory)).toBe(true);
  });

  it("rejects malformed pending event identity, target, time and depth", () => {
    const invalidators: Array<(event: EventInstance) => void> = [
      (event) => (event.definitionId = "event.missing"),
      (event) => (event.eventId = "  "),
      (event) => (event.targetType = "unknown" as EventInstance["targetType"]),
      (event) => (event.createdMinute = Number.NaN),
      (event) => (event.createdMinute = 1),
      (event) => (event.chainDepth = -1),
      (event) => (event.chainDepth = 100),
      (event) => (event.deferredOffline = "yes" as unknown as boolean),
      (event) => (event.selectedChoiceId = "already-selected"),
      (event) => (event.settlementId = "already-settled"),
    ];
    for (const invalidate of invalidators) {
      const state = initial();
      const event = pendingEvent();
      invalidate(event);
      state.eventSystem.events.push(event);
      expect(validateEventSystem(state)).toBe(false);
    }
  });

  it("validates pending deadlines, terminal events, heat maps, cooldowns and case history", () => {
    const definition = EVENT_DEFINITIONS[0]!;
    const pending = initial();
    const deadline = pendingEvent();
    deadline.dueMinute = 60;
    pending.eventSystem.events.push(deadline);
    pending.scheduledTasks.push({
      id: "coverage-event-deadline",
      kind: "event_deadline",
      dueMinute: 60,
      phase: 8,
      eventId: deadline.eventId,
    });
    expect(validateEventSystem(pending)).toBe(true);

    for (const status of ["resolved", "cancelled"] as const) {
      const state = initial();
      const event = pendingEvent();
      event.status = status;
      event.settlementId = `settlement:${event.eventId}`;
      event.selectedChoiceId =
        status === "resolved" ? definition.choices[0]!.id : null;
      state.eventSystem.events.push(event);
      state.appliedRequestIds.push(event.settlementId);
      expect(validateEventSystem(state)).toBe(true);
    }

    const invalidators: Array<(state: GameState) => void> = [
      (state) => (state.eventSystem.cooldowns["event.missing:target"] = 0),
      (state) => (state.eventSystem.cooldowns[`${definition.id}:`] = 0),
      (state) =>
        (state.eventSystem.cooldowns[`${definition.id}:target`] = Number.NaN),
      (state) => (state.eventSystem.cooldowns[`${definition.id}:target`] = 1),
      (state) => (state.eventSystem.businessHeat["business.missing"] = 0),
      (state) =>
        (state.eventSystem.businessHeat["business.missing"] = MAX_HEAT + 1),
      (state) => (state.eventSystem.districtHeat["district.missing"] = 0),
      (state) => (state.eventSystem.districtHeat["district.southside"] = -1),
      (state) => delete state.eventSystem.districtHeat["district.southside"],
      (state) =>
        state.eventSystem.investigations.push({
          caseId: " ",
          targetType: "player",
          targetId: "id",
          openedMinute: 0,
          severity: 1,
          status: "active",
        }),
      (state) =>
        state.eventSystem.investigations.push({
          caseId: "case",
          targetType: "player",
          targetId: " ",
          openedMinute: 0,
          severity: 1,
          status: "active",
        }),
      (state) =>
        state.eventSystem.investigations.push({
          caseId: "case",
          targetType: "player",
          targetId: "id",
          openedMinute: 0,
          severity: 4 as 1 | 2 | 3,
          status: "active",
        }),
      (state) =>
        state.eventSystem.news.push({
          newsId: "bad",
          minute: 0,
          headline: " ",
          body: "Body",
          eventId: null,
        }),
    ];
    for (const invalidate of invalidators) {
      const state = initial();
      invalidate(state);
      expect(validateEventSystem(state)).toBe(false);
    }
  });

  it("rejects missing event choices and invalid investigation responses atomically", () => {
    const state = initial();
    const missingEvent = executeEventCommand(state, {
      type: "resolveEvent",
      requestId: "coverage-missing-event",
      eventId: "missing-event",
      choiceId: "choice",
    });
    expect(missingEvent).toMatchObject({
      ok: false,
      error: { code: "INVALID_OPERATION" },
    });

    const event = pendingEvent();
    state.eventSystem.events.push(event);
    expect(
      executeEventCommand(state, {
        type: "resolveEvent",
        requestId: "coverage-invalid-choice",
        eventId: event.eventId,
        choiceId: "missing-choice",
      }),
    ).toMatchObject({ ok: false, error: { code: "INVALID_OPERATION" } });

    const invalidChoice = executeEventCommand(state, {
      type: "resolveInvestigation",
      requestId: "coverage-invalid-investigation-choice",
      caseId: "missing-case",
      choice: "invalid" as "cooperate",
    });
    expect(invalidChoice).toMatchObject({
      ok: false,
      error: { code: "INVALID_OPERATION" },
    });
    expect(state.revision).toBe(0);
  });
});
