import { DISTRICT_DEFINITIONS, PROPERTY_DEFINITIONS } from "../content/city";
import {
  DAILY_LOCAL_HEAT_DECAY,
  DAILY_PLAYER_HEAT_DECAY,
  EVENT_CHECK_INTERVAL_MINUTES,
  EVENT_CHAIN_DEPTH_LIMIT,
  EVENT_DEFINITIONS,
  HEAT_RECOVERY_INTERVAL_MINUTES,
  MAX_EVENT_HISTORY,
  MAX_HEAT,
  MAX_NEWS_HISTORY,
  MAX_PENDING_EVENTS,
  validateEventContent,
} from "../content/events";
import type { EventDefinition, EventEffect } from "../content/events";
import { recordLedgerTransaction } from "./ledger";
import {
  appendAppliedRequestIds,
  hasAppliedRequestId,
} from "./workingCollections";
import { hasFactionDisputeInDistrict } from "./territory";
import { businessInventoryAccountId } from "./businesses";
import { nextUint32 } from "./rng";
import type {
  DomainError,
  EventInstance,
  EventCommand,
  EventCheckTask,
  EventSystemState,
  EventTargetType,
  GameState,
  HeatRecoveryTask,
  PoliceClosureEndTask,
  Result,
  ScheduledTask,
} from "./types";

const PHASE = 8;
export function initializeEventSystem(
  clockMinute: number,
  nextId: number,
): {
  eventSystem: EventSystemState;
  scheduledTasks: ScheduledTask[];
  nextId: number;
} {
  const heatMinute =
    (Math.floor(clockMinute / HEAT_RECOVERY_INTERVAL_MINUTES) + 1) *
    HEAT_RECOVERY_INTERVAL_MINUTES;
  let eventMinute =
    Math.floor(clockMinute / EVENT_CHECK_INTERVAL_MINUTES) *
      EVENT_CHECK_INTERVAL_MINUTES +
    12 * 60;
  if (eventMinute <= clockMinute) eventMinute += EVENT_CHECK_INTERVAL_MINUTES;
  const eventSystem: EventSystemState = {
    events: [],
    news: [],
    cooldowns: {},
    playerHeat: 0,
    businessHeat: {},
    districtHeat: Object.fromEntries(
      DISTRICT_DEFINITIONS.map((d) => [d.id, 0]),
    ),
    investigations: [],
    closures: [],
    suspendedTargetIds: [],
    nextEventNumber: 1,
    nextCaseNumber: 1,
  };
  return {
    eventSystem,
    scheduledTasks: [
      {
        id: taskId(nextId),
        dueMinute: eventMinute,
        phase: PHASE,
        kind: "event_check",
      },
      {
        id: taskId(nextId + 1),
        dueMinute: heatMinute,
        phase: PHASE,
        kind: "heat_recovery",
      },
    ],
    nextId: nextId + 2,
  };
}

export function executeEventCommand(
  state: GameState,
  command: EventCommand,
): Result<GameState> {
  if (!validRequest(state, command.requestId))
    return failure(
      "DUPLICATE_REQUEST",
      "Request ID is invalid or already used.",
    );
  if (command.type === "resolveInvestigation")
    return resolveInvestigation(state, command);
  if (validateEventContent().length)
    return failure("INVALID_OPERATION", "Event content is invalid.");
  const event = state.eventSystem.events.find(
    (e) => e.eventId === command.eventId && e.status === "pending",
  );
  if (!event)
    return failure("INVALID_OPERATION", "Pending event was not found.");
  const definition = EVENT_DEFINITIONS.find((d) => d.id === event.definitionId);
  const choice = definition?.choices.find((c) => c.id === command.choiceId);
  if (!definition || !choice)
    return failure("INVALID_OPERATION", "Event choice is invalid.");
  if (!targetExists(state, event.targetType, event.targetId))
    return cancelMissingTarget(state, event, command.requestId);
  return resolveEvent(
    state,
    event,
    definition,
    choice.id,
    command.requestId,
    state.clockMinute,
    false,
  );
}

function resolveInvestigation(
  state: GameState,
  command: Extract<EventCommand, { type: "resolveInvestigation" }>,
): Result<GameState> {
  if (
    !(["counsel", "cooperate", "contest"] as string[]).includes(command.choice)
  )
    return failure("INVALID_OPERATION", "Investigation response is invalid.");
  const record = state.eventSystem.investigations.find(
    (i) => i.caseId === command.caseId && i.status === "active",
  );
  if (!record)
    return failure("INVALID_OPERATION", "Active investigation was not found.");
  if (!targetExists(state, record.targetType, record.targetId)) {
    return {
      ok: true,
      value: {
        ...state,
        revision: state.revision + 1,
        appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
          command.requestId,
        ]),
        eventSystem: {
          ...state.eventSystem,
          investigations: state.eventSystem.investigations.map((i) =>
            i.caseId === record.caseId ? { ...i, status: "resolved" } : i,
          ),
        },
      },
    };
  }
  let draft: GameState;
  if (command.choice === "counsel") {
    const cost = 500 * record.severity;
    const cash = state.accounts["account.player.cash"];
    if (!cash || cash.balanceCents < cost)
      return failure(
        "INSUFFICIENT_FUNDS",
        "There are not enough funds for legal representation.",
      );
    const tx = recordLedgerTransaction(state, {
      requestId: command.requestId,
      minute: state.clockMinute,
      cause: "police_fine",
      postings: [
        { accountId: cash.id, deltaCents: -cost },
        { accountId: "account.expense.event_resolution", deltaCents: cost },
      ],
    });
    if (!tx.ok) return tx;
    draft = tx.value;
  } else
    draft = {
      ...state,
      revision: state.revision + 1,
      appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
        command.requestId,
      ]),
    };
  const amount =
    command.choice === "contest" ? 5 : command.choice === "cooperate" ? -3 : -5;
  const targetEvent: EventInstance = {
    eventId: `case-event:${record.caseId}`,
    definitionId: "event.police.interview",
    targetType: record.targetType,
    targetId: record.targetId,
    createdMinute: record.openedMinute,
    dueMinute: null,
    status: "resolved",
    selectedChoiceId: command.choice,
    settlementId: null,
    chainDepth: 0,
    deferredOffline: false,
  };
  draft = applyHeat(
    draft,
    targetEvent,
    amount,
    record.targetType === "business"
      ? "business"
      : record.targetType === "district"
        ? "district"
        : "player",
    state.clockMinute,
  );
  return {
    ok: true,
    value: {
      ...draft,
      eventSystem: {
        ...draft.eventSystem,
        investigations: draft.eventSystem.investigations.map((i) =>
          i.caseId === record.caseId ? { ...i, status: "resolved" } : i,
        ),
      },
    },
  };
}

export function settleEventCheckTask(
  state: GameState,
  task: EventCheckTask,
  offline: boolean,
): Result<GameState> {
  if (validateEventContent().length)
    return failure("INVALID_OPERATION", "Event content is invalid.");
  const pending = state.eventSystem.events.filter(
    (e) => e.status === "pending",
  ).length;
  const eligible = eligibleTargets(state);
  const minute = task.dueMinute;
  const eligibleDefinitions = EVENT_DEFINITIONS.filter((d) =>
    eligible.some((target) =>
      eventCanTarget(
        state,
        d.id,
        d.targetType,
        target.type,
        target.id,
        minute,
        d.cooldownMinutes,
      ),
    ),
  );
  let draft = state;
  if (pending < MAX_PENDING_EVENTS && eligibleDefinitions.length) {
    const defRoll = nextUint32(draft.rng);
    draft = { ...draft, rng: defRoll.rng };
    const total = eligibleDefinitions.reduce((sum, d) => sum + d.weight, 0);
    let ticket = defRoll.value % total;
    let definition = eligibleDefinitions[0]!;
    for (const candidate of eligibleDefinitions) {
      if (ticket < candidate.weight) {
        definition = candidate;
        break;
      }
      ticket -= candidate.weight;
    }
    const targets = eligible.filter((t) =>
      eventCanTarget(
        draft,
        definition.id,
        definition.targetType,
        t.type,
        t.id,
        minute,
        definition.cooldownMinutes,
      ),
    );
    const targetRoll = nextUint32(draft.rng);
    draft = { ...draft, rng: targetRoll.rng };
    const target = targets[targetRoll.value % targets.length]!;
    const isOfflineCritical = offline && definition.critical;
    const deferred =
      isOfflineCritical &&
      (draft.personal.difficulty === "casual" ||
        draft.personal.difficulty === "standard");
    const autoHardcore =
      isOfflineCritical && draft.personal.difficulty === "hardcore";
    const timed =
      draft.personal.difficulty === "ruthless" && definition.critical;
    const dueMinute = timed ? minute + definition.deadlineMinutes : null;
    const eventId = `event-${draft.eventSystem.nextEventNumber.toString().padStart(6, "0")}`;
    const instance: EventInstance = {
      eventId,
      definitionId: definition.id,
      targetType: target.type,
      targetId: target.id,
      createdMinute: minute,
      dueMinute,
      status: "pending",
      selectedChoiceId: null,
      settlementId: null,
      chainDepth: 0,
      deferredOffline: deferred,
    };
    const nextId = draft.nextId;
    const eventSystem = {
      ...draft.eventSystem,
      nextEventNumber: draft.eventSystem.nextEventNumber + 1,
      cooldowns: {
        ...draft.eventSystem.cooldowns,
        [`${definition.id}:${target.id}`]: minute,
      },
      events: trimEvents([...draft.eventSystem.events, instance]),
      news: appendNews(draft.eventSystem.news, {
        newsId: `news-${nextId.toString().padStart(6, "0")}`,
        minute,
        headline: definition.headline,
        body: definition.body,
        eventId,
      }),
    };
    draft = { ...draft, nextId: nextId + 1, eventSystem };
    if (deferred && target.type === "business")
      draft = {
        ...draft,
        eventSystem: {
          ...draft.eventSystem,
          suspendedTargetIds: [
            ...new Set([...draft.eventSystem.suspendedTargetIds, target.id]),
          ],
        },
      };
    if (autoHardcore) {
      const settled = resolveEvent(
        draft,
        instance,
        definition,
        definition.defaultChoiceId,
        `event:${eventId}:hardcore-default`,
        minute,
        true,
      );
      if (!settled.ok) return settled;
      draft = settled.value;
    }
    if (!definition.critical) {
      const settled = resolveEvent(
        draft,
        instance,
        definition,
        definition.defaultChoiceId,
        `event:${eventId}:routine`,
        minute,
        true,
      );
      if (!settled.ok) return settled;
      draft = settled.value;
    } else if (timed && dueMinute !== null) {
      const id = taskId(draft.nextId);
      draft = {
        ...draft,
        nextId: draft.nextId + 1,
        scheduledTasks: [
          ...draft.scheduledTasks,
          { id, dueMinute, phase: PHASE, kind: "event_deadline", eventId },
        ],
      };
    }
  }
  const nextMinute = minute + EVENT_CHECK_INTERVAL_MINUTES;
  if (!Number.isSafeInteger(nextMinute))
    return failure("OVERFLOW", "Event schedule exceeds safe game minutes.");
  const id = taskId(draft.nextId);
  return {
    ok: true,
    value: {
      ...draft,
      nextId: draft.nextId + 1,
      scheduledTasks: [
        ...draft.scheduledTasks.filter((t) => t.kind !== "event_check"),
        { id, dueMinute: nextMinute, phase: PHASE, kind: "event_check" },
      ],
    },
  };
}

export function settleEventDeadlineTask(
  state: GameState,
  eventId: string,
  dueMinute: number,
): Result<GameState> {
  const event = state.eventSystem.events.find(
    (e) => e.eventId === eventId && e.status === "pending",
  );
  if (!event || event.dueMinute !== dueMinute)
    return failure("INVALID_TASK", `Event deadline ${eventId} is invalid.`);
  if (!targetExists(state, event.targetType, event.targetId))
    return cancelMissingTarget(state, event, `event:${eventId}:target-missing`);
  const definition = EVENT_DEFINITIONS.find((d) => d.id === event.definitionId);
  if (!definition)
    return failure("INVALID_TASK", "Event definition is missing.");
  return resolveEvent(
    state,
    event,
    definition,
    definition.defaultChoiceId,
    `event:${eventId}:deadline`,
    dueMinute,
    true,
  );
}

export function settleHeatRecoveryTask(
  state: GameState,
  task: HeatRecoveryTask,
): Result<GameState> {
  const dueMinute = task.dueMinute + HEAT_RECOVERY_INTERVAL_MINUTES;
  if (!Number.isSafeInteger(dueMinute))
    return failure(
      "OVERFLOW",
      "Heat recovery schedule exceeds safe game minutes.",
    );
  const nextId = state.nextId;
  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      nextId: nextId + 1,
      eventSystem: {
        ...state.eventSystem,
        playerHeat: Math.max(
          0,
          state.eventSystem.playerHeat - DAILY_PLAYER_HEAT_DECAY,
        ),
        businessHeat: decayMap(state.eventSystem.businessHeat),
        districtHeat: decayMap(state.eventSystem.districtHeat),
      },
      scheduledTasks: [
        ...state.scheduledTasks,
        { id: taskId(nextId), dueMinute, phase: PHASE, kind: "heat_recovery" },
      ],
    },
  };
}

export function settlePoliceClosureTask(
  state: GameState,
  task: PoliceClosureEndTask,
): Result<GameState> {
  const closure = state.eventSystem.closures.find(
    (c) =>
      c.closureId === task.closureId &&
      c.status === "active" &&
      c.dueMinute === task.dueMinute,
  );
  if (!closure)
    return failure(
      "INVALID_TASK",
      `Police closure task ${task.id} is invalid.`,
    );
  const remaining = state.eventSystem.closures.some(
    (c) =>
      c.businessId === closure.businessId &&
      c.closureId !== closure.closureId &&
      c.status === "active",
  );
  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      eventSystem: {
        ...state.eventSystem,
        closures: state.eventSystem.closures.map((c) =>
          c.closureId === closure.closureId ? { ...c, status: "ended" } : c,
        ),
      },
      businessState: {
        ...state.businessState,
        businesses: state.businessState.businesses.map((b) =>
          b.businessId === closure.businessId &&
          !remaining &&
          b.status === "active"
            ? { ...b, isOpen: closure.restoreOpen }
            : b,
        ),
      },
      scheduledTasks: state.scheduledTasks.filter((t) => t.id !== task.id),
    },
  };
}

export function validateEventSystem(state: GameState): boolean {
  const system = state.eventSystem;
  const pendingEvents =
    system?.events?.filter((event) => event.status === "pending") ?? [];
  if (
    !system ||
    !Array.isArray(system.events) ||
    !Array.isArray(system.news) ||
    !Array.isArray(system.investigations) ||
    !Array.isArray(system.closures) ||
    !Array.isArray(system.suspendedTargetIds) ||
    validateEventContent().length > 0 ||
    system.events.length > MAX_EVENT_HISTORY ||
    pendingEvents.length > MAX_PENDING_EVENTS ||
    system.news.length > MAX_NEWS_HISTORY ||
    !Number.isSafeInteger(system.playerHeat) ||
    system.playerHeat < 0 ||
    system.playerHeat > MAX_HEAT ||
    !Number.isSafeInteger(system.nextEventNumber) ||
    system.nextEventNumber < 1 ||
    !Number.isSafeInteger(system.nextCaseNumber) ||
    system.nextCaseNumber < 1 ||
    state.scheduledTasks.filter((task) => task.kind === "event_check")
      .length !== 1 ||
    state.scheduledTasks.filter((task) => task.kind === "heat_recovery")
      .length !== 1 ||
    state.scheduledTasks.some(
      (task) =>
        (task.kind === "event_check" || task.kind === "heat_recovery") &&
        (!Number.isSafeInteger(task.dueMinute) ||
          task.dueMinute <= state.clockMinute),
    )
  )
    return false;
  const eventIds = new Set<string>();
  for (const e of system.events) {
    const definition = EVENT_DEFINITIONS.find((d) => d.id === e.definitionId);
    if (
      !definition ||
      !e.eventId.trim() ||
      !(["player", "business", "vehicle", "district"] as string[]).includes(
        e.targetType,
      ) ||
      eventIds.has(e.eventId) ||
      definition.targetType !== e.targetType ||
      !Number.isSafeInteger(e.createdMinute) ||
      e.createdMinute < 0 ||
      e.createdMinute > state.clockMinute ||
      !Number.isSafeInteger(e.chainDepth) ||
      e.chainDepth < 0 ||
      e.chainDepth > EVENT_CHAIN_DEPTH_LIMIT ||
      !("boolean" === typeof e.deferredOffline)
    )
      return false;
    eventIds.add(e.eventId);
    if (e.status === "pending") {
      if (
        e.settlementId !== null ||
        e.selectedChoiceId !== null ||
        (e.dueMinute !== null &&
          (!Number.isSafeInteger(e.dueMinute) ||
            e.dueMinute <= state.clockMinute))
      )
        return false;
      const tasks = state.scheduledTasks.filter(
        (t) => t.kind === "event_deadline" && t.eventId === e.eventId,
      );
      if (
        e.dueMinute === null
          ? tasks.length !== 0
          : tasks.length !== 1 || tasks[0]!.dueMinute !== e.dueMinute
      )
        return false;
    } else if (
      !(e.status === "resolved" || e.status === "cancelled") ||
      e.settlementId !== `settlement:${e.eventId}` ||
      (e.status === "resolved" &&
        !definition.choices.some(
          (choice) => choice.id === e.selectedChoiceId,
        )) ||
      (e.status === "cancelled" && e.selectedChoiceId !== null) ||
      !hasAppliedRequestId(state.appliedRequestIds, e.settlementId)
    )
      return false;
  }
  for (const id of system.suspendedTargetIds) {
    if (
      !system.events.some(
        (e) =>
          e.status === "pending" &&
          e.targetType === "business" &&
          e.targetId === id &&
          e.deferredOffline,
      )
    )
      return false;
  }
  for (const [id, minute] of Object.entries(system.cooldowns)) {
    const [definitionId, targetId] = id.split(":");
    if (
      !EVENT_DEFINITIONS.some((definition) => definition.id === definitionId) ||
      !targetId ||
      !Number.isSafeInteger(minute) ||
      minute < 0 ||
      minute > state.clockMinute
    )
      return false;
  }
  for (const [id, value] of Object.entries(system.businessHeat)) {
    if (
      !state.businessState.businesses.some((b) => b.businessId === id) ||
      !Number.isSafeInteger(value) ||
      value < 0 ||
      value > MAX_HEAT
    )
      return false;
  }
  for (const [id, value] of Object.entries(system.districtHeat)) {
    if (
      !DISTRICT_DEFINITIONS.some((d) => d.id === id) ||
      !Number.isSafeInteger(value) ||
      value < 0 ||
      value > MAX_HEAT
    )
      return false;
  }
  if (Object.keys(system.districtHeat).length !== DISTRICT_DEFINITIONS.length)
    return false;
  const caseIds = new Set<string>();
  for (const investigation of system.investigations) {
    if (
      caseIds.has(investigation.caseId) ||
      !investigation.caseId.trim() ||
      !investigation.targetId.trim() ||
      !(["player", "business", "vehicle", "district"] as string[]).includes(
        investigation.targetType,
      ) ||
      !Number.isSafeInteger(investigation.openedMinute) ||
      investigation.openedMinute < 0 ||
      investigation.openedMinute > state.clockMinute ||
      ![1, 2, 3].includes(investigation.severity) ||
      !(["active", "resolved"] as string[]).includes(investigation.status)
    )
      return false;
    caseIds.add(investigation.caseId);
  }
  const closureIds = new Set<string>();
  for (const closure of system.closures) {
    if (
      closureIds.has(closure.closureId) ||
      !Number.isSafeInteger(closure.dueMinute) ||
      closure.dueMinute < 0 ||
      !state.businessState.businesses.some(
        (b) => b.businessId === closure.businessId,
      )
    )
      return false;
    closureIds.add(closure.closureId);
    const tasks = state.scheduledTasks.filter(
      (t) =>
        t.kind === "police_closure_end" && t.closureId === closure.closureId,
    );
    if (
      closure.status === "active"
        ? tasks.length !== 1 || tasks[0]!.dueMinute !== closure.dueMinute
        : tasks.length !== 0
    )
      return false;
  }
  return system.news.every(
    (entry) =>
      Number.isSafeInteger(entry.minute) &&
      entry.minute >= 0 &&
      entry.minute <= state.clockMinute &&
      entry.headline.trim().length > 0 &&
      entry.body.trim().length > 0,
  );
}

function resolveEvent(
  state: GameState,
  event: EventInstance,
  definition: EventDefinition,
  choiceId: string,
  requestId: string,
  minute: number,
  automatic: boolean,
): Result<GameState> {
  let choice = definition.choices.find((c) => c.id === choiceId);
  if (!choice) return failure("INVALID_OPERATION", "Event choice is invalid.");
  if (automatic && !canAfford(state, event, choice.effects))
    choice = definition.choices[1];
  const resolvedChoiceId = choice.id;
  const settlementId = `settlement:${event.eventId}`;
  if (hasAppliedRequestId(state.appliedRequestIds, settlementId))
    return failure(
      "DUPLICATE_REQUEST",
      "Event settlement has already been applied.",
    );
  const cashEffects = choice.effects.filter(
    (effect): effect is Extract<EventEffect, { kind: "cash" }> =>
      effect.kind === "cash",
  );
  let draft = state;
  if (cashEffects.length) {
    const deltas = new Map<string, number>();
    for (const effect of cashEffects) {
      const accountId =
        effect.payer === "business" && event.targetType === "business"
          ? `account.business.${event.targetId}.cash`
          : "account.player.cash";
      if (!draft.accounts[accountId])
        return failure("INVALID_ACCOUNT", "Event cash account is missing.");
      const total = (deltas.get(accountId) ?? 0) + effect.cents;
      if (!Number.isSafeInteger(total))
        return failure("OVERFLOW", "Event cash effects exceed safe cents.");
      deltas.set(accountId, total);
    }
    const external = draft.accounts["account.external.world"];
    if (!external)
      return failure("INVALID_ACCOUNT", "Event cash account is missing.");
    const totalCashDelta = [...deltas.values()].reduce(
      (sum, amount) => sum + amount,
      0,
    );
    if (!Number.isSafeInteger(totalCashDelta))
      return failure("OVERFLOW", "Event cash effects exceed safe cents.");
    const postings: { accountId: string; deltaCents: number }[] = [];
    for (const [accountId, deltaCents] of deltas) {
      const account = draft.accounts[accountId]!;
      if (!Number.isSafeInteger(account.balanceCents + deltaCents))
        return failure("OVERFLOW", "Event cash effect exceeds safe balance.");
      if (deltaCents < 0 && account.balanceCents < -deltaCents)
        return failure(
          "INSUFFICIENT_FUNDS",
          "There are not enough funds for this event choice.",
        );
      postings.push({ accountId, deltaCents });
    }
    if (!Number.isSafeInteger(external.balanceCents - totalCashDelta))
      return failure("OVERFLOW", "Event cash effect exceeds safe balance.");
    postings.push({ accountId: external.id, deltaCents: -totalCashDelta });
    const tx = recordLedgerTransaction(draft, {
      requestId: `${settlementId}:ledger`,
      minute,
      cause: "event_resolution",
      postings,
      appliedRequestIds: [settlementId, requestId],
    });
    if (!tx.ok) return tx;
    draft = tx.value;
  } else
    draft = {
      ...draft,
      appliedRequestIds: appendAppliedRequestIds(draft.appliedRequestIds, [
        settlementId,
        requestId,
      ]),
    };
  for (const effect of choice.effects) {
    if (effect.kind === "cash") continue;
    if (effect.kind === "heat")
      draft = applyHeat(draft, event, effect.amount, effect.target, minute);
    else if (effect.kind === "stock_loss") {
      if (event.targetType === "business") {
        const result = loseStock(
          draft,
          event.targetId,
          effect.units,
          minute,
          `${settlementId}:stock:${effect.units}`,
        );
        if (!result.ok) return result;
        draft = result.value;
      }
    } else if (effect.kind === "closure" && event.targetType === "business") {
      const result = createClosure(draft, event, effect.minutes, minute);
      if (!result.ok) return result;
      draft = result.value;
    } else if (effect.kind === "investigation")
      draft = createInvestigation(
        draft,
        event.targetType,
        event.targetId,
        effect.severity,
        minute,
      );
  }
  const completed = {
    ...event,
    status: "resolved" as const,
    selectedChoiceId: resolvedChoiceId,
    settlementId,
  };
  draft = {
    ...draft,
    revision: state.revision + 1,
    nextId: draft.nextId + 1,
    eventSystem: {
      ...draft.eventSystem,
      events: draft.eventSystem.events.map((e) =>
        e.eventId === event.eventId ? completed : e,
      ),
      suspendedTargetIds: draft.eventSystem.suspendedTargetIds.filter(
        (id) => id !== event.targetId,
      ),
      news: appendNews(draft.eventSystem.news, {
        newsId: `news-${draft.nextId.toString().padStart(6, "0")}`,
        minute,
        headline: `Decision: ${definition.headline}`,
        body: `${choice.label}${automatic ? " (automatic outcome)" : ""}.`,
        eventId: event.eventId,
      }),
    },
    scheduledTasks: draft.scheduledTasks.filter(
      (t) => !(t.kind === "event_deadline" && t.eventId === event.eventId),
    ),
  };
  const chainId = definition.chainEventId;
  if (chainId && event.chainDepth < EVENT_CHAIN_DEPTH_LIMIT) {
    const chained = spawnChainedEvent(draft, event, chainId, minute);
    if (!chained.ok) return chained;
    draft = chained.value;
  }
  return { ok: true, value: draft };
}

function spawnChainedEvent(
  state: GameState,
  parent: EventInstance,
  definitionId: string,
  minute: number,
): Result<GameState> {
  const definition = EVENT_DEFINITIONS.find((d) => d.id === definitionId);
  if (
    !definition ||
    parent.chainDepth + 1 > EVENT_CHAIN_DEPTH_LIMIT ||
    state.eventSystem.events.filter((event) => event.status === "pending")
      .length >= MAX_PENDING_EVENTS
  )
    return { ok: true, value: state };
  let targetType = parent.targetType,
    targetId = parent.targetId;
  if (definition.targetType !== targetType) {
    const target = eligibleTargets(state).find(
      (t) => t.type === definition.targetType,
    );
    if (!target) return { ok: true, value: state };
    targetType = target.type;
    targetId = target.id;
  }
  const eventId = `event-${state.eventSystem.nextEventNumber.toString().padStart(6, "0")}`;
  const inst: EventInstance = {
    eventId,
    definitionId,
    targetType,
    targetId,
    createdMinute: minute,
    dueMinute: null,
    status: "pending",
    selectedChoiceId: null,
    settlementId: null,
    chainDepth: parent.chainDepth + 1,
    deferredOffline: false,
  };
  const n = state.nextId;
  return {
    ok: true,
    value: {
      ...state,
      nextId: n + 1,
      eventSystem: {
        ...state.eventSystem,
        cooldowns: {
          ...state.eventSystem.cooldowns,
          [`${definition.id}:${targetId}`]: minute,
        },
        nextEventNumber: state.eventSystem.nextEventNumber + 1,
        events: trimEvents([...state.eventSystem.events, inst]),
        news: appendNews(state.eventSystem.news, {
          newsId: `news-${n.toString().padStart(6, "0")}`,
          minute,
          headline: definition.headline,
          body: definition.body,
          eventId,
        }),
      },
    },
  };
}

function applyHeat(
  state: GameState,
  event: EventInstance,
  amount: number,
  target: "player" | "business" | "district",
  minute: number,
): GameState {
  const system = state.eventSystem;
  const next = { ...system };
  let districtTargetId = event.targetId;
  if (target === "player") next.playerHeat = clamp(system.playerHeat + amount);
  else if (target === "business" && event.targetType === "business") {
    const heat = system.businessHeat[event.targetId] ?? 0;
    next.businessHeat = {
      ...system.businessHeat,
      [event.targetId]: clamp(heat + amount),
    };
  } else if (target === "district") {
    const district =
      event.targetType === "district"
        ? event.targetId
        : event.targetType === "business"
          ? districtForBusiness(state, event.targetId)
          : DISTRICT_DEFINITIONS[0]!.id;
    districtTargetId = district;
    const heat = system.districtHeat[district] ?? 0;
    next.districtHeat = {
      ...system.districtHeat,
      [district]: clamp(heat + amount),
    };
  }
  const effective =
    target === "player"
      ? next.playerHeat
      : target === "business"
        ? (next.businessHeat[event.targetId] ?? 0)
        : (next.districtHeat[districtTargetId] ?? 0);
  return effective >= 61
    ? createInvestigation(
        { ...state, eventSystem: next },
        event.targetType,
        event.targetId,
        2,
        minute,
      )
    : { ...state, eventSystem: next };
}

function createInvestigation(
  state: GameState,
  targetType: EventTargetType,
  targetId: string,
  severity: 1 | 2 | 3,
  minute: number,
): GameState {
  if (
    state.eventSystem.investigations.some(
      (i) =>
        i.targetType === targetType &&
        i.targetId === targetId &&
        i.status === "active",
    )
  )
    return state;
  const n = state.eventSystem.nextCaseNumber;
  const caseId = `case-${n.toString().padStart(6, "0")}`;
  return {
    ...state,
    eventSystem: {
      ...state.eventSystem,
      nextCaseNumber: n + 1,
      investigations: [
        ...state.eventSystem.investigations,
        {
          caseId,
          targetType,
          targetId,
          severity,
          openedMinute: minute,
          status: "active",
        },
      ],
    },
  };
}

function createClosure(
  state: GameState,
  event: EventInstance,
  minutes: number,
  minute: number,
): Result<GameState> {
  const business = state.businessState.businesses.find(
    (b) => b.businessId === event.targetId && b.status === "active",
  );
  if (!business) return { ok: true, value: state };
  const dueMinute = minute + minutes;
  if (!Number.isSafeInteger(dueMinute))
    return failure("OVERFLOW", "Closure duration exceeds safe game time.");
  const prior = state.eventSystem.closures.find(
    (c) => c.businessId === business.businessId && c.status === "active",
  );
  const closureId = `closure-${state.nextId.toString().padStart(6, "0")}`;
  const restoreOpen = prior?.restoreOpen ?? business.isOpen;
  const nextId = state.nextId;
  return {
    ok: true,
    value: {
      ...state,
      nextId: nextId + 1,
      eventSystem: {
        ...state.eventSystem,
        closures: [
          ...state.eventSystem.closures,
          {
            closureId,
            businessId: business.businessId,
            eventId: event.eventId,
            dueMinute,
            restoreOpen,
            status: "active",
          },
        ],
      },
      businessState: {
        ...state.businessState,
        businesses: state.businessState.businesses.map((b) =>
          b.businessId === business.businessId ? { ...b, isOpen: false } : b,
        ),
      },
      scheduledTasks: [
        ...state.scheduledTasks,
        {
          id: taskId(nextId),
          dueMinute,
          phase: PHASE,
          kind: "police_closure_end",
          closureId,
        },
      ],
    },
  };
}

function loseStock(
  state: GameState,
  businessId: string,
  units: number,
  minute: number,
  requestId: string,
): Result<GameState> {
  const b = state.businessState.businesses.find(
    (x) => x.businessId === businessId && x.status === "active",
  );
  if (!b || b.stockUnits === 0 || units === 0)
    return { ok: true, value: state };
  const lost = Math.min(units, b.stockUnits);
  const cost =
    lost === b.stockUnits
      ? b.stockCostCents
      : Math.floor((b.stockCostCents * lost) / b.stockUnits);
  const tx = recordLedgerTransaction(state, {
    requestId,
    minute,
    cause: "event_resolution",
    postings: [
      {
        accountId: businessInventoryAccountId(b.ownerId, state.playerId),
        deltaCents: -cost,
      },
      { accountId: "account.expense.supply_loss", deltaCents: cost },
    ],
  });
  if (!tx.ok) return tx;
  return {
    ok: true,
    value: {
      ...tx.value,
      businessState: {
        ...tx.value.businessState,
        businesses: tx.value.businessState.businesses.map((x) =>
          x.businessId === businessId
            ? {
                ...x,
                stockUnits: x.stockUnits - lost,
                stockCostCents: x.stockCostCents - cost,
              }
            : x,
        ),
      },
    },
  };
}

function cancelMissingTarget(
  state: GameState,
  event: EventInstance,
  requestId: string,
): Result<GameState> {
  const settlementId = `settlement:${event.eventId}`;
  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      nextId: state.nextId + 1,
      appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
        requestId,
        settlementId,
      ]),
      eventSystem: {
        ...state.eventSystem,
        events: state.eventSystem.events.map((e) =>
          e.eventId === event.eventId
            ? { ...e, status: "cancelled", settlementId }
            : e,
        ),
        suspendedTargetIds: state.eventSystem.suspendedTargetIds.filter(
          (id) => id !== event.targetId,
        ),
        news: appendNews(state.eventSystem.news, {
          newsId: `news-${state.nextId.toString().padStart(6, "0")}`,
          minute: state.clockMinute,
          headline: "Event cancelled",
          body: "The event target is no longer available.",
          eventId: event.eventId,
        }),
      },
      scheduledTasks: state.scheduledTasks.filter(
        (t) => !(t.kind === "event_deadline" && t.eventId === event.eventId),
      ),
    },
  };
}

function eligibleTargets(
  state: GameState,
): { type: EventTargetType; id: string }[] {
  return [
    { type: "player", id: state.playerId },
    ...state.businessState.businesses
      .filter((b) => b.status === "active")
      .map((b) => ({ type: "business" as const, id: b.businessId })),
    ...state.personal.vehicles
      .filter((v) => v.assignedOperationId === null)
      .map((v) => ({ type: "vehicle" as const, id: v.vehicleId })),
    ...DISTRICT_DEFINITIONS.map((d) => ({
      type: "district" as const,
      id: d.id,
    })),
  ];
}

export function eventCanTarget(
  state: GameState,
  definitionId: string,
  targetType: EventTargetType,
  candidateType: EventTargetType,
  candidateId: string,
  minute = state.clockMinute,
  cooldownMinutes = 0,
): boolean {
  return (
    targetType === candidateType &&
    (definitionId !== "event.district.dispute" ||
      (candidateType === "district" &&
        hasFactionDisputeInDistrict(state, candidateId))) &&
    (state.eventSystem.cooldowns[`${definitionId}:${candidateId}`] ===
      undefined ||
      minute - state.eventSystem.cooldowns[`${definitionId}:${candidateId}`]! >=
        cooldownMinutes)
  );
}
function targetExists(
  state: GameState,
  type: EventTargetType,
  id: string,
): boolean {
  return type === "player"
    ? id === state.playerId
    : type === "business"
      ? state.businessState.businesses.some(
          (b) => b.businessId === id && b.status === "active",
        )
      : type === "vehicle"
        ? state.personal.vehicles.some((v) => v.vehicleId === id)
        : DISTRICT_DEFINITIONS.some((d) => d.id === id);
}
function districtForBusiness(state: GameState, businessId: string): string {
  const business = state.businessState.businesses.find(
    (b) => b.businessId === businessId,
  );
  return (
    PROPERTY_DEFINITIONS.find((p) => p.id === business?.propertyId)
      ?.districtId ?? DISTRICT_DEFINITIONS[0]!.id
  );
}
function clamp(value: number): number {
  return Math.max(0, Math.min(MAX_HEAT, value));
}
function decayMap(record: Record<string, number>): Record<string, number> {
  return Object.fromEntries(
    Object.entries(record).map(([id, value]) => [
      id,
      Math.max(0, value - DAILY_LOCAL_HEAT_DECAY),
    ]),
  );
}
function appendNews(
  news: EventSystemState["news"],
  entry: EventSystemState["news"][number],
): EventSystemState["news"] {
  return [...news, entry].slice(-MAX_NEWS_HISTORY);
}
function trimEvents(
  events: EventSystemState["events"],
): EventSystemState["events"] {
  return events.length <= MAX_EVENT_HISTORY
    ? events
    : events.slice(-MAX_EVENT_HISTORY);
}
function validRequest(state: GameState, id: string): boolean {
  return (
    !!id.trim() &&
    id.length <= 120 &&
    !hasAppliedRequestId(state.appliedRequestIds, id)
  );
}
function canAfford(
  state: GameState,
  event: EventInstance,
  effects: readonly EventEffect[],
): boolean {
  const costs = new Map<string, number>();
  for (const effect of effects) {
    if (effect.kind !== "cash") continue;
    const accountId =
      effect.payer === "business" && event.targetType === "business"
        ? `account.business.${event.targetId}.cash`
        : "account.player.cash";
    const total = (costs.get(accountId) ?? 0) + effect.cents;
    if (!Number.isSafeInteger(total)) return false;
    costs.set(accountId, total);
  }
  return [...costs].every(
    ([accountId, delta]) =>
      Number.isSafeInteger(
        (state.accounts[accountId]?.balanceCents ?? -1) + delta,
      ) &&
      (delta >= 0 || (state.accounts[accountId]?.balanceCents ?? -1) >= -delta),
  );
}
function taskId(n: number): string {
  return `task-${n.toString().padStart(6, "0")}`;
}
function failure<T = never>(
  code: DomainError["code"],
  message: string,
): Result<T> {
  return { ok: false, error: { code, message } };
}
