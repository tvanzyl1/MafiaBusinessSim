import type { DomainError, GameState, Result } from "./types";
import {
  CONTACT_DEFINITIONS,
  HOUSING_DEFINITIONS,
  JOB_DEFINITIONS,
  VEHICLE_DEFINITIONS,
} from "../content/personal";

export function validateState(state: GameState): Result<true> {
  if (
    state.stateVersion !== 2 ||
    !Number.isSafeInteger(state.revision) ||
    state.revision < 0 ||
    !Number.isSafeInteger(state.clockMinute) ||
    state.clockMinute < 0
  ) {
    return invalid(
      "INVALID_TIME",
      "State version, revision, or game minute is invalid.",
    );
  }
  if (
    state.rng.algorithm !== "xorshift32" ||
    state.rng.version !== 1 ||
    !Number.isSafeInteger(state.rng.state) ||
    state.rng.state <= 0 ||
    state.rng.state > 0xffff_ffff
  ) {
    return invalid(
      "INVALID_SEED",
      "Persisted RNG algorithm, version, or state is invalid.",
    );
  }
  if (
    !state.playerId ||
    !Number.isSafeInteger(state.nextId) ||
    state.nextId < 1 ||
    !state.accounts["account.player.cash"]
  ) {
    return invalid(
      "INVALID_ACCOUNT",
      "Player identity, next ID counter, or player account is invalid.",
    );
  }
  if (!validatePersonalState(state))
    return invalid(
      "INVALID_TASK",
      "Personal profile, offers, operations or expenses are invalid.",
    );

  const balances = new Map<string, number>();
  for (const [accountId, account] of Object.entries(state.accounts)) {
    if (
      account.id !== accountId ||
      account.currency !== "USD" ||
      !Number.isSafeInteger(account.balanceCents)
    )
      return invalid("INVALID_AMOUNT", `Account ${accountId} is invalid.`);
    balances.set(accountId, 0);
  }

  const transactionIds = new Set<string>();
  for (const transaction of state.journal) {
    if (
      transactionIds.has(transaction.id) ||
      !Number.isSafeInteger(transaction.minute) ||
      transaction.minute < 0 ||
      !transaction.requestId ||
      transaction.postings.length < 2
    ) {
      return invalid(
        "DUPLICATE_REQUEST",
        `Journal transaction ${transaction.id} has invalid identity or time.`,
      );
    }
    transactionIds.add(transaction.id);
    let total = 0;
    for (const posting of transaction.postings) {
      const balance = balances.get(posting.accountId);
      if (balance === undefined || !Number.isSafeInteger(posting.deltaCents))
        return invalid(
          "INVALID_ACCOUNT",
          `Posting in ${transaction.id} references an invalid account or amount.`,
        );
      total += posting.deltaCents;
      const next = balance + posting.deltaCents;
      if (!Number.isSafeInteger(total) || !Number.isSafeInteger(next))
        return invalid(
          "OVERFLOW",
          `Journal transaction ${transaction.id} exceeds safe cents.`,
        );
      balances.set(posting.accountId, next);
    }
    if (total !== 0)
      return invalid(
        "INVALID_AMOUNT",
        `Journal transaction ${transaction.id} does not balance.`,
      );
  }

  for (const [accountId, account] of Object.entries(state.accounts)) {
    if (balances.get(accountId) !== account.balanceCents)
      return invalid(
        "INVALID_AMOUNT",
        `Account ${accountId} does not reconcile to the journal.`,
      );
  }
  if (
    new Set(state.appliedRequestIds).size !== state.appliedRequestIds.length ||
    state.appliedRequestIds.some(
      (requestId) => !requestId.trim() || requestId.length > 120,
    )
  )
    return invalid("DUPLICATE_REQUEST", "Applied request IDs must be unique.");
  const taskIds = new Set<string>();
  for (const task of state.scheduledTasks) {
    if (
      taskIds.has(task.id) ||
      !Number.isSafeInteger(task.dueMinute) ||
      task.dueMinute <= state.clockMinute ||
      !Number.isSafeInteger(task.phase) ||
      task.phase < 0
    ) {
      return invalid("INVALID_TASK", `Scheduled task ${task.id} is invalid.`);
    }
    if (
      (task.kind === "credit" &&
        (!Number.isSafeInteger(task.amountCents) ||
          task.amountCents <= 0 ||
          !state.accounts[task.accountId])) ||
      (task.kind === "operation_completion" &&
        !state.personal.operations.some(
          (operation) =>
            operation.operationId === task.operationId &&
            operation.status === "active" &&
            operation.dueMinute === task.dueMinute,
        )) ||
      (task.kind === "daily_expense" &&
        task.expense !== "rent" &&
        task.expense !== "living") ||
      (task.kind === "offer_refresh" &&
        task.dueMinute !== state.personal.nextOfferRefreshMinute)
    )
      return invalid("INVALID_TASK", `Scheduled task ${task.id} is invalid.`);
    taskIds.add(task.id);
  }
  if (
    state.personal.operations.some(
      (operation) =>
        operation.status === "active" &&
        !state.scheduledTasks.some(
          (task) =>
            task.kind === "operation_completion" &&
            task.operationId === operation.operationId,
        ),
    )
  )
    return invalid(
      "INVALID_TASK",
      "Active personal operation has no completion task.",
    );
  return { ok: true, value: true };
}

function validatePersonalState(state: GameState): boolean {
  const personal = state.personal;
  if (
    !personal ||
    typeof personal.playerName !== "string" ||
    personal.playerName.trim().length < 1 ||
    personal.playerName.length > 80 ||
    !["casual", "standard", "ruthless", "hardcore"].includes(
      personal.difficulty,
    ) ||
    !Object.hasOwn(HOUSING_DEFINITIONS, personal.housingId) ||
    !Number.isSafeInteger(personal.arrearsCents) ||
    personal.arrearsCents < 0 ||
    !Number.isSafeInteger(personal.nextOfferRefreshMinute) ||
    personal.nextOfferRefreshMinute <= state.clockMinute
  )
    return false;
  if (
    state.accounts["account.player.arrears"]?.balanceCents !==
    -personal.arrearsCents
  )
    return false;
  const contacts = new Set<string>();
  for (const contact of personal.contacts) {
    if (
      contacts.has(contact.id) ||
      !CONTACT_DEFINITIONS.some(
        (definition) =>
          definition.id === contact.id &&
          definition.namePool.includes(contact.name) &&
          definition.role === contact.role,
      ) ||
      !Number.isSafeInteger(contact.metMinute) ||
      contact.metMinute < 0 ||
      contact.metMinute > state.clockMinute
    )
      return false;
    contacts.add(contact.id);
  }
  const offers = new Set<string>();
  for (const offer of personal.offers) {
    if (
      offers.has(offer.offerId) ||
      !JOB_DEFINITIONS.some(
        (job) => job.id === offer.definitionId && !job.guaranteedFallback,
      ) ||
      !Number.isSafeInteger(offer.expiresAtMinute) ||
      offer.expiresAtMinute <= state.clockMinute
    )
      return false;
    offers.add(offer.offerId);
  }
  const operationIds = new Set<string>();
  let activeOperations = 0;
  for (const operation of personal.operations) {
    if (
      operationIds.has(operation.operationId) ||
      !JOB_DEFINITIONS.some((job) => job.id === operation.jobDefinitionId) ||
      (operation.status !== "active" && operation.status !== "completed") ||
      !Number.isSafeInteger(operation.startedMinute) ||
      !Number.isSafeInteger(operation.dueMinute) ||
      operation.startedMinute < 0 ||
      operation.dueMinute <= operation.startedMinute ||
      !Number.isSafeInteger(operation.rewardCents) ||
      operation.rewardCents <= 0 ||
      (operation.status === "active" && operation.settlementId !== null) ||
      (operation.status === "completed" &&
        (operation.settlementId !== `settlement:${operation.operationId}` ||
          !state.appliedRequestIds.includes(operation.settlementId)))
    )
      return false;
    if (operation.status === "active") activeOperations += 1;
    operationIds.add(operation.operationId);
  }
  if (activeOperations > 1) return false;
  const vehicleIds = new Set<string>();
  for (const vehicle of personal.vehicles) {
    const definition = VEHICLE_DEFINITIONS.find(
      (entry) => entry.id === vehicle.definitionId,
    );
    if (
      vehicleIds.has(vehicle.vehicleId) ||
      !definition ||
      vehicle.cargoCapacityUnits !== definition.cargoCapacityUnits ||
      !Number.isSafeInteger(vehicle.purchasedMinute) ||
      vehicle.purchasedMinute < 0 ||
      vehicle.purchasedMinute > state.clockMinute
    )
      return false;
    vehicleIds.add(vehicle.vehicleId);
  }
  return true;
}

function invalid<T = never>(
  code: DomainError["code"],
  message: string,
): Result<T> {
  return { ok: false, error: { code, message } };
}
