import type { DomainError, GameState, Result } from "./types";

export function validateState(state: GameState): Result<true> {
  if (
    state.stateVersion !== 1 ||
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
      task.phase < 0 ||
      !Number.isSafeInteger(task.amountCents) ||
      task.amountCents <= 0 ||
      !state.accounts[task.accountId]
    ) {
      return invalid("INVALID_TASK", `Scheduled task ${task.id} is invalid.`);
    }
    taskIds.add(task.id);
  }
  return { ok: true, value: true };
}

function invalid<T = never>(
  code: DomainError["code"],
  message: string,
): Result<T> {
  return { ok: false, error: { code, message } };
}
