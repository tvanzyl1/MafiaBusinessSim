import {
  CONTACT_DEFINITIONS,
  DAILY_OFFER_ROTATION_MINUTES,
  EXPENSE_MULTIPLIER_BPS,
  HOUSING_DEFINITIONS,
  JOB_DEFINITIONS,
  ROTATING_OFFER_COUNT,
  VEHICLE_DEFINITIONS,
} from "../content/personal";
import { nextUint32 } from "./rng";
import { recordLedgerTransaction } from "./ledger";
import {
  appendAppliedRequestIds,
  hasAppliedRequestId,
} from "./workingCollections";
import type {
  DailyExpenseTask,
  DomainError,
  GameState,
  JobOffer,
  OfferRefreshTask,
  OperationCompletionTask,
  PersonalCommand,
  PersonalState,
  Result,
  ScheduledTask,
  GameDifficulty,
} from "./types";

export const FALLBACK_OFFER_ID = "offer.guaranteed-fallback";
const MINUTES_PER_DAY = 1_440;

export function getDailyExpenseAmountCents(
  housingId: PersonalState["housingId"],
  difficulty: GameDifficulty,
  expense: DailyExpenseTask["expense"],
): number {
  const housing = HOUSING_DEFINITIONS[housingId];
  const baseAmountCents =
    expense === "rent" ? housing.dailyRentCents : housing.dailyLivingCents;
  return Math.floor(
    (baseAmountCents * EXPENSE_MULTIPLIER_BPS[difficulty]) / 10_000,
  );
}

export function initializePersonalState(input: {
  playerName: string;
  difficulty: GameDifficulty;
  clockMinute: number;
  rng: GameState["rng"];
  nextId: number;
}): {
  personal: PersonalState;
  rng: GameState["rng"];
  nextId: number;
  scheduledTasks: ScheduledTask[];
} {
  const playerName = input.playerName.trim().slice(0, 80) || "Player";
  const firstDayDue =
    (Math.floor(input.clockMinute / MINUTES_PER_DAY) + 1) * MINUTES_PER_DAY;
  const nextOfferRefreshMinute = Math.max(
    input.clockMinute + DAILY_OFFER_ROTATION_MINUTES,
    firstDayDue,
  );
  const contacts = [
    contactInstance("contact.eddie-mechanic", input.clockMinute, input.rng)
      .contact,
  ];
  const generated = generateOffers({
    contacts,
    vehicles: [],
    dueMinute: input.clockMinute,
    expiresAtMinute: nextOfferRefreshMinute,
    rng: input.rng,
    nextId: input.nextId,
  });
  let nextId = generated.nextId;
  const dailyRent: DailyExpenseTask = {
    id: taskId(nextId++),
    dueMinute: firstDayDue,
    phase: 1,
    kind: "daily_expense",
    expense: "rent",
  };
  const dailyLiving: DailyExpenseTask = {
    id: taskId(nextId++),
    dueMinute: firstDayDue,
    phase: 2,
    kind: "daily_expense",
    expense: "living",
  };
  const offerRefresh: OfferRefreshTask = {
    id: taskId(nextId++),
    dueMinute: nextOfferRefreshMinute,
    phase: 3,
    kind: "offer_refresh",
  };
  return {
    personal: {
      playerName,
      streetReputation: 0,
      difficulty: input.difficulty,
      housingId: "housing.southside-apartment",
      homePropertyId: null,
      arrearsCents: 0,
      contacts,
      offers: generated.offers,
      operations: [],
      vehicles: [],
      nextOfferRefreshMinute,
    },
    rng: generated.rng,
    nextId,
    scheduledTasks: [dailyRent, dailyLiving, offerRefresh],
  };
}

export function executePersonalCommand(
  state: GameState,
  command: PersonalCommand,
): Result<GameState> {
  if (!validRequestId(command.requestId))
    return failure(
      "INVALID_REQUEST_ID",
      "Request ID must contain 1–120 characters.",
    );
  if (hasAppliedRequestId(state.appliedRequestIds, command.requestId))
    return failure("DUPLICATE_REQUEST", "Request ID has already been applied.");

  if (command.type === "startJob") return startJob(state, command);
  if (command.type === "purchaseVehicle")
    return purchaseVehicle(state, command);
  if (command.type === "upgradeVehicle") return upgradeVehicle(state, command);
  if (command.type === "changeHousing") return changeHousing(state, command);
  return payArrears(state, command);
}

export function settleOperationTask(
  state: GameState,
  task: OperationCompletionTask,
): Result<GameState> {
  const operation = state.personal.operations.find(
    (entry) => entry.operationId === task.operationId,
  );
  if (
    !operation ||
    operation.status !== "active" ||
    operation.dueMinute !== task.dueMinute
  )
    return failure(
      "INVALID_TASK",
      `Operation task ${task.id} has no active operation.`,
    );

  const settlementId = `settlement:${operation.operationId}`;
  const result = recordLedgerTransaction(state, {
    requestId: settlementId,
    minute: task.dueMinute,
    cause: "job_payment",
    postings: [
      {
        accountId: "account.external.world",
        deltaCents: -operation.rewardCents,
      },
      { accountId: "account.player.cash", deltaCents: operation.rewardCents },
    ],
  });
  if (!result.ok) return result;

  const definition = JOB_DEFINITIONS.find(
    (job) => job.id === operation.jobDefinitionId,
  );
  let rng = result.value.rng;
  let contacts = result.value.personal.contacts;
  if (
    definition?.unlockContactId &&
    !contacts.some((contact) => contact.id === definition.unlockContactId)
  ) {
    const generated = contactInstance(
      definition.unlockContactId,
      task.dueMinute,
      rng,
    );
    contacts = [...contacts, generated.contact];
    rng = generated.rng;
  }
  return {
    ok: true,
    value: {
      ...result.value,
      rng,
      personal: {
        ...result.value.personal,
        streetReputation: Math.min(
          100,
          result.value.personal.streetReputation + 2,
        ),
        contacts,
        operations: result.value.personal.operations.map((entry) =>
          entry.operationId === operation.operationId
            ? { ...entry, status: "completed", settlementId }
            : entry,
        ),
      },
    },
  };
}

export function settleDailyExpenseTask(
  state: GameState,
  task: DailyExpenseTask,
): Result<GameState> {
  const amountCents = getDailyExpenseAmountCents(
    state.personal.housingId,
    state.personal.difficulty,
    task.expense,
  );
  if (task.expense === "rent" && state.personal.homePropertyId) {
    const nextDue = task.dueMinute + MINUTES_PER_DAY;
    if (!Number.isSafeInteger(nextDue))
      return failure("OVERFLOW", "Next rent time exceeds safe game minutes.");
    return {
      ok: true,
      value: {
        ...state,
        nextId: state.nextId + 1,
        scheduledTasks: [
          ...state.scheduledTasks,
          { ...task, id: taskId(state.nextId), dueMinute: nextDue },
        ],
      },
    };
  }
  const cash = state.accounts["account.player.cash"];
  if (!cash)
    return failure("INVALID_ACCOUNT", "Player cash account is missing.");
  const isPaid = cash.balanceCents >= amountCents;
  const expenseAccount =
    task.expense === "rent" ? "account.expense.rent" : "account.expense.living";
  const postings = isPaid
    ? [
        { accountId: "account.player.cash", deltaCents: -amountCents },
        { accountId: expenseAccount, deltaCents: amountCents },
      ]
    : [
        { accountId: "account.player.arrears", deltaCents: -amountCents },
        { accountId: expenseAccount, deltaCents: amountCents },
      ];
  const result = recordLedgerTransaction(state, {
    requestId: `daily:${task.expense}:${task.dueMinute}`,
    minute: task.dueMinute,
    cause: isPaid ? "daily_expense" : "expense_arrear",
    postings,
  });
  if (!result.ok) return result;
  const nextDue = task.dueMinute + MINUTES_PER_DAY;
  if (!Number.isSafeInteger(nextDue))
    return failure("OVERFLOW", "Next daily expense exceeds safe game minutes.");
  const nextTask: DailyExpenseTask = {
    ...task,
    id: taskId(result.value.nextId),
    dueMinute: nextDue,
  };
  return {
    ok: true,
    value: {
      ...result.value,
      nextId: result.value.nextId + 1,
      personal: {
        ...result.value.personal,
        arrearsCents:
          result.value.personal.arrearsCents + (isPaid ? 0 : amountCents),
      },
      scheduledTasks: [...result.value.scheduledTasks, nextTask],
    },
  };
}

export function refreshJobOffers(
  state: GameState,
  task: OfferRefreshTask,
): Result<GameState> {
  const nextRefresh = task.dueMinute + DAILY_OFFER_ROTATION_MINUTES;
  if (!Number.isSafeInteger(nextRefresh))
    return failure(
      "OVERFLOW",
      "Next job offer rotation exceeds safe game minutes.",
    );
  const generated = generateOffers({
    contacts: state.personal.contacts,
    vehicles: state.personal.vehicles,
    dueMinute: task.dueMinute,
    expiresAtMinute: nextRefresh,
    rng: state.rng,
    nextId: state.nextId,
  });
  const nextTask: OfferRefreshTask = {
    id: taskId(generated.nextId),
    dueMinute: nextRefresh,
    phase: task.phase,
    kind: "offer_refresh",
  };
  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      nextId: generated.nextId + 1,
      rng: generated.rng,
      personal: {
        ...state.personal,
        offers: generated.offers,
        nextOfferRefreshMinute: nextRefresh,
      },
      scheduledTasks: [...state.scheduledTasks, nextTask],
    },
  };
}

function startJob(
  state: GameState,
  command: Extract<PersonalCommand, { type: "startJob" }>,
): Result<GameState> {
  if (state.personal.operations.some((entry) => entry.status === "active"))
    return failure(
      "ACTIVE_OPERATION",
      "Finish the active personal operation first.",
    );
  const isFallback = command.offerId === FALLBACK_OFFER_ID;
  if (isFallback && state.personal.difficulty === "hardcore")
    return failure(
      "INVALID_JOB",
      "Guaranteed fallback work is unavailable on Hardcore.",
    );
  const offer = state.personal.offers.find(
    (entry) => entry.offerId === command.offerId,
  );
  if (!isFallback && (!offer || offer.expiresAtMinute <= state.clockMinute))
    return failure(
      "INVALID_JOB",
      "That job offer has expired or is unavailable.",
    );
  const definitionId = isFallback ? "job.wash-vehicles" : offer?.definitionId;
  const definition = JOB_DEFINITIONS.find((job) => job.id === definitionId);
  if (!definition)
    return failure("INVALID_JOB", "Job definition is not available.");
  if (
    definition.requirementContactIds.some(
      (id) => !state.personal.contacts.some((contact) => contact.id === id),
    )
  )
    return failure("INVALID_JOB", "A required contact has not been met.");
  if (
    definition.minimumCargoCapacityUnits > 0 &&
    state.personal.vehicles.every(
      (vehicle) =>
        vehicle.cargoCapacityUnits < definition.minimumCargoCapacityUnits,
    )
  )
    return failure("INVALID_JOB", "The required transport is not available.");
  const dueMinute = state.clockMinute + definition.durationMinutes;
  if (!Number.isSafeInteger(dueMinute))
    return failure(
      "OVERFLOW",
      "Job completion time exceeds safe game minutes.",
    );
  const operationId = `operation-${state.nextId.toString().padStart(6, "0")}`;
  const completionTask: OperationCompletionTask = {
    id: taskId(state.nextId + 1),
    dueMinute,
    phase: 0,
    kind: "operation_completion",
    operationId,
  };
  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      nextId: state.nextId + 2,
      appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
        command.requestId,
      ]),
      personal: {
        ...state.personal,
        offers: isFallback
          ? state.personal.offers
          : state.personal.offers.filter(
              (entry) => entry.offerId !== command.offerId,
            ),
        operations: [
          ...state.personal.operations,
          {
            operationId,
            jobDefinitionId: definition.id,
            startedMinute: state.clockMinute,
            dueMinute,
            rewardCents: definition.rewardCents,
            status: "active",
            settlementId: null,
          },
        ],
      },
      scheduledTasks: [...state.scheduledTasks, completionTask],
    },
  };
}

function purchaseVehicle(
  state: GameState,
  command: Extract<PersonalCommand, { type: "purchaseVehicle" }>,
): Result<GameState> {
  const definition = VEHICLE_DEFINITIONS.find(
    (vehicle) => vehicle.id === command.vehicleDefinitionId,
  );
  if (!definition)
    return failure("INVALID_VEHICLE", "Vehicle definition is not available.");
  const cash = state.accounts["account.player.cash"];
  if (!cash)
    return failure("INVALID_ACCOUNT", "Player cash account is missing.");
  if (cash.balanceCents < definition.purchasePriceCents)
    return failure(
      "INSUFFICIENT_FUNDS",
      "There is not enough available cash for this vehicle.",
    );
  const result = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "vehicle_purchase",
    postings: [
      {
        accountId: "account.player.cash",
        deltaCents: -definition.purchasePriceCents,
      },
      {
        accountId: "account.asset.vehicles",
        deltaCents: definition.purchasePriceCents,
      },
    ],
  });
  if (!result.ok) return result;
  const vehicleId = `vehicle-player-${state.nextId.toString().padStart(6, "0")}`;
  return {
    ok: true,
    value: {
      ...result.value,
      revision: state.revision + 1,
      nextId: result.value.nextId + 1,
      personal: {
        ...result.value.personal,
        vehicles: [
          ...result.value.personal.vehicles,
          {
            vehicleId,
            definitionId: definition.id,
            purchasedMinute: state.clockMinute,
            cargoCapacityUnits: definition.cargoCapacityUnits,
            upgradeLevel: 0,
            condition: 100,
            assignedOperationId: null,
          },
        ],
      },
    },
  };
}

function upgradeVehicle(
  state: GameState,
  command: Extract<PersonalCommand, { type: "upgradeVehicle" }>,
): Result<GameState> {
  const vehicle = state.personal.vehicles.find(
    (entry) => entry.vehicleId === command.vehicleId,
  );
  const definition = VEHICLE_DEFINITIONS.find(
    (entry) => entry.id === vehicle?.definitionId,
  );
  if (!vehicle || !definition?.upgrade || vehicle.upgradeLevel !== 0)
    return failure(
      "INVALID_VEHICLE",
      "This vehicle has no available cargo upgrade.",
    );
  if (vehicle.assignedOperationId !== null)
    return failure(
      "ACTIVE_OPERATION",
      "A vehicle assigned to an operation cannot be upgraded.",
    );
  const cash = state.accounts["account.player.cash"];
  if (!cash)
    return failure("INVALID_ACCOUNT", "Player cash account is missing.");
  if (cash.balanceCents < definition.upgrade.costCents)
    return failure(
      "INSUFFICIENT_FUNDS",
      "There is not enough available cash for this vehicle upgrade.",
    );
  const transaction = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "vehicle_upgrade",
    postings: [
      {
        accountId: "account.player.cash",
        deltaCents: -definition.upgrade.costCents,
      },
      {
        accountId: "account.asset.vehicles",
        deltaCents: definition.upgrade.costCents,
      },
    ],
  });
  if (!transaction.ok) return transaction;
  return {
    ok: true,
    value: {
      ...transaction.value,
      revision: state.revision + 1,
      personal: {
        ...transaction.value.personal,
        vehicles: transaction.value.personal.vehicles.map((entry) =>
          entry.vehicleId === vehicle.vehicleId
            ? {
                ...entry,
                cargoCapacityUnits:
                  entry.cargoCapacityUnits +
                  definition.upgrade!.additionalCargoUnits,
                upgradeLevel: 1,
              }
            : entry,
        ),
      },
    },
  };
}

function changeHousing(
  state: GameState,
  command: Extract<PersonalCommand, { type: "changeHousing" }>,
): Result<GameState> {
  if (
    command.housingId !== "housing.motel" ||
    state.personal.housingId === "housing.motel" ||
    state.personal.arrearsCents <= 0
  )
    return failure(
      "INVALID_HOUSING",
      "The motel recovery option is available when rent arrears exist.",
    );
  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
        command.requestId,
      ]),
      personal: {
        ...state.personal,
        housingId: command.housingId,
        homePropertyId: null,
      },
    },
  };
}

function payArrears(
  state: GameState,
  command: Extract<PersonalCommand, { type: "payArrears" }>,
): Result<GameState> {
  const cash = state.accounts["account.player.cash"];
  if (!cash)
    return failure("INVALID_ACCOUNT", "Player cash account is missing.");
  if (
    !Number.isSafeInteger(command.amountCents) ||
    command.amountCents <= 0 ||
    command.amountCents > state.personal.arrearsCents ||
    command.amountCents > cash.balanceCents
  )
    return failure(
      "INVALID_AMOUNT",
      "Arrears payment must be positive and within cash and arrears balances.",
    );
  const result = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "arrears_payment",
    postings: [
      { accountId: "account.player.cash", deltaCents: -command.amountCents },
      { accountId: "account.player.arrears", deltaCents: command.amountCents },
    ],
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: {
      ...result.value,
      personal: {
        ...result.value.personal,
        arrearsCents: state.personal.arrearsCents - command.amountCents,
      },
    },
  };
}

function generateOffers(input: {
  contacts: PersonalState["contacts"];
  vehicles: PersonalState["vehicles"];
  dueMinute: number;
  expiresAtMinute: number;
  rng: GameState["rng"];
  nextId: number;
}): { offers: JobOffer[]; rng: GameState["rng"]; nextId: number } {
  const unlocked = new Set(input.contacts.map((contact) => contact.id));
  const capacity = Math.max(
    0,
    ...input.vehicles.map((vehicle) => vehicle.cargoCapacityUnits),
  );
  const eligible = JOB_DEFINITIONS.filter(
    (job) =>
      !job.guaranteedFallback &&
      job.requirementContactIds.every((id) => unlocked.has(id)) &&
      job.minimumCargoCapacityUnits <= capacity,
  );
  let rng = input.rng;
  const shuffled = [...eligible];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const draw = nextUint32(rng);
    rng = draw.rng;
    const swapIndex = draw.value % (index + 1);
    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex]!,
      shuffled[index]!,
    ];
  }
  let nextId = input.nextId;
  const offers = shuffled.slice(0, ROTATING_OFFER_COUNT).map((definition) => {
    const offerId = `offer-${nextId.toString().padStart(6, "0")}`;
    nextId += 1;
    return {
      offerId,
      definitionId: definition.id,
      expiresAtMinute: input.expiresAtMinute,
    };
  });
  return { offers, rng, nextId };
}

function contactInstance(
  id: string,
  metMinute: number,
  rng: GameState["rng"],
): { contact: PersonalState["contacts"][number]; rng: GameState["rng"] } {
  const definition = CONTACT_DEFINITIONS.find((contact) => contact.id === id);
  if (!definition) throw new Error(`Unknown contact ${id}.`);
  if (definition.namePool.length === 1) {
    return {
      contact: {
        id,
        name: definition.namePool[0]!,
        role: definition.role,
        metMinute,
      },
      rng,
    };
  }
  const draw = nextUint32(rng);
  return {
    contact: {
      id,
      name: definition.namePool[draw.value % definition.namePool.length]!,
      role: definition.role,
      metMinute,
    },
    rng: draw.rng,
  };
}

function taskId(sequence: number): string {
  return `task-${sequence.toString().padStart(6, "0")}`;
}

function validRequestId(id: string): boolean {
  return typeof id === "string" && id.trim().length > 0 && id.length <= 120;
}

function failure<T = never>(
  code: DomainError["code"],
  message: string,
): Result<T> {
  return { ok: false, error: { code, message } };
}
