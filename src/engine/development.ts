import { PROPERTY_DEFINITIONS } from "../content/city";
import { MAX_NEWS_HISTORY } from "../content/events";
import {
  DEVELOPMENT_BUILD_COST_CENTS_BY_PROPERTY,
  DEVELOPMENT_BUILD_MINUTES,
  DEVELOPMENT_POPULATION_UNITS,
  DISTRICT_POPULATION_CAP_UNITS,
} from "../content/territory";
import { recordLedgerTransaction } from "./ledger";
import { hasAppliedRequestId } from "./workingCollections";
import { isDevelopmentProperty } from "./territory";
import type {
  DevelopmentCommand,
  DevelopmentCompletionTask,
  GameState,
  Result,
} from "./types";

export function executeDevelopmentCommand(
  state: GameState,
  command: DevelopmentCommand,
): Result<GameState> {
  if (
    !command.requestId.trim() ||
    command.requestId.length > 120 ||
    hasAppliedRequestId(state.appliedRequestIds, command.requestId)
  )
    return failure(
      "INVALID_REQUEST_ID",
      "Request ID is invalid or already used.",
    );
  const property = state.realEstate.properties.find(
    (entry) => entry.propertyId === command.propertyId,
  );
  const costCents =
    DEVELOPMENT_BUILD_COST_CENTS_BY_PROPERTY[command.propertyId];
  const dueMinute = state.clockMinute + DEVELOPMENT_BUILD_MINUTES;
  if (
    costCents === undefined ||
    !Number.isSafeInteger(costCents) ||
    costCents <= 0
  )
    return failure(
      "INVALID_PROPERTY",
      "This parcel has no configured build plan.",
    );
  if (
    !property ||
    !isDevelopmentProperty(command.propertyId) ||
    property.ownerId !== state.playerId ||
    property.developedTypeId !== null ||
    property.forSale ||
    property.forLease ||
    state.territoryState.developmentProjects.some(
      (project) => project.propertyId === property.propertyId,
    ) ||
    state.realEstate.leases.some(
      (lease) =>
        lease.propertyId === property.propertyId && lease.status === "active",
    ) ||
    state.businessState.businesses.some(
      (business) =>
        business.propertyId === property.propertyId &&
        business.status === "active",
    )
  )
    return failure(
      "INVALID_PROPERTY",
      "Development requires an owned, vacant, predefined site that has not been built.",
    );
  if (!Number.isSafeInteger(dueMinute))
    return failure(
      "OVERFLOW",
      "Development completion time exceeds the game clock.",
    );
  const cash = state.accounts["account.player.cash"];
  if (!cash || cash.balanceCents < costCents)
    return failure(
      "INSUFFICIENT_FUNDS",
      "There is not enough available cash to reserve construction funds.",
    );
  const reserved = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "development_reservation",
    postings: [
      { accountId: cash.id, deltaCents: -costCents },
      { accountId: "account.asset.development_escrow", deltaCents: costCents },
    ],
  });
  if (!reserved.ok) return reserved;
  const task: DevelopmentCompletionTask = {
    id: `task-${reserved.value.nextId.toString().padStart(6, "0")}`,
    dueMinute,
    phase: 0,
    kind: "development_completion",
    propertyId: property.propertyId,
  };
  return {
    ok: true,
    value: {
      ...reserved.value,
      nextId: reserved.value.nextId + 1,
      territoryState: {
        ...reserved.value.territoryState,
        developmentProjects: [
          ...reserved.value.territoryState.developmentProjects,
          {
            propertyId: property.propertyId,
            ownerId: state.playerId,
            startedMinute: state.clockMinute,
            dueMinute,
            costCents,
            status: "building",
            settlementId: null,
          },
        ],
      },
      scheduledTasks: [...reserved.value.scheduledTasks, task],
    },
  };
}

export function settleDevelopmentCompletionTask(
  state: GameState,
  task: DevelopmentCompletionTask,
): Result<GameState> {
  const project = state.territoryState.developmentProjects.find(
    (entry) => entry.propertyId === task.propertyId,
  );
  const property = state.realEstate.properties.find(
    (entry) => entry.propertyId === task.propertyId,
  );
  if (
    !project ||
    project.status !== "building" ||
    project.dueMinute !== task.dueMinute ||
    task.dueMinute !== state.clockMinute ||
    !property ||
    property.ownerId !== project.ownerId ||
    property.developedTypeId !== null ||
    state.realEstate.leases.some(
      (lease) =>
        lease.propertyId === property.propertyId && lease.status === "active",
    ) ||
    state.businessState.businesses.some(
      (business) =>
        business.propertyId === property.propertyId &&
        business.status === "active",
    )
  )
    return failure(
      "INVALID_TASK",
      "Development completion no longer matches its reserved vacant site.",
    );
  const bookValueCents = property.bookValueCents + project.costCents;
  if (!Number.isSafeInteger(bookValueCents))
    return failure("OVERFLOW", "Developed property value exceeds safe cents.");
  const posted = recordLedgerTransaction(state, {
    requestId: `development:settle:${task.propertyId}:${task.dueMinute}`,
    minute: task.dueMinute,
    cause: "property_development",
    postings: [
      {
        accountId: "account.asset.development_escrow",
        deltaCents: -project.costCents,
      },
      { accountId: "account.asset.properties", deltaCents: project.costCents },
    ],
  });
  if (!posted.ok) return posted;
  const districtId = PROPERTY_DEFINITIONS.find(
    (entry) => entry.id === task.propertyId,
  )!.districtId;
  const currentPopulation =
    posted.value.territoryState.districtPopulationUnits[districtId] ?? 0;
  const nextId = posted.value.nextId;
  return {
    ok: true,
    value: {
      ...posted.value,
      nextId: nextId + 1,
      realEstate: {
        ...posted.value.realEstate,
        properties: posted.value.realEstate.properties.map((entry) =>
          entry.propertyId === task.propertyId
            ? {
                ...entry,
                bookValueCents,
                developedTypeId: "property-type.commercial",
              }
            : entry,
        ),
      },
      territoryState: {
        ...posted.value.territoryState,
        developmentProjects:
          posted.value.territoryState.developmentProjects.map((entry) =>
            entry.propertyId === task.propertyId
              ? { ...entry, status: "completed", settlementId: task.id }
              : entry,
          ),
        districtPopulationUnits: {
          ...posted.value.territoryState.districtPopulationUnits,
          [districtId]: Math.min(
            DISTRICT_POPULATION_CAP_UNITS,
            currentPopulation + DEVELOPMENT_POPULATION_UNITS,
          ),
        },
      },
      eventSystem: {
        ...posted.value.eventSystem,
        news: [
          ...posted.value.eventSystem.news,
          {
            newsId: `news-${nextId.toString().padStart(6, "0")}`,
            minute: task.dueMinute,
            headline: "A new commercial building opens",
            body: `Development finished at ${task.propertyId}. The completed site adds capacity to its district.`,
            eventId: null,
          },
        ].slice(-MAX_NEWS_HISTORY),
      },
    },
  };
}

function failure<T = never>(
  code:
    | "INVALID_REQUEST_ID"
    | "INVALID_PROPERTY"
    | "INSUFFICIENT_FUNDS"
    | "OVERFLOW"
    | "INVALID_TASK",
  message: string,
): Result<T> {
  return { ok: false, error: { code, message } };
}
