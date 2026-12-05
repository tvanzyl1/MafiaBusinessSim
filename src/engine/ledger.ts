import type {
  DomainError,
  GameState,
  JournalTransaction,
  Posting,
  Result,
  JournalTransaction as Transaction,
} from "./types";
import {
  appendAppliedRequestIds,
  appendJournalTransaction,
  hasAppliedRequestId,
} from "./workingCollections";

export function recordLedgerTransaction(
  state: GameState,
  input: {
    requestId: string;
    minute: number;
    cause: Transaction["cause"];
    postings: Posting[];
    appliedRequestIds?: string[];
  },
): Result<GameState> {
  if (
    !input.requestId.trim() ||
    input.requestId.length > 120 ||
    hasAppliedRequestId(state.appliedRequestIds, input.requestId)
  )
    return failure(
      state,
      "DUPLICATE_REQUEST",
      "Transaction request ID is invalid or already applied.",
    );
  if (
    !Number.isSafeInteger(input.minute) ||
    input.minute < 0 ||
    input.postings.length < 2
  )
    return failure(
      state,
      "INVALID_TIME",
      "Transaction time or postings are invalid.",
    );

  let total = 0;
  const accounts = { ...state.accounts };
  for (const posting of input.postings) {
    const account = accounts[posting.accountId];
    if (!account || !Number.isSafeInteger(posting.deltaCents))
      return failure(
        state,
        "INVALID_ACCOUNT",
        "Transaction account or amount is invalid.",
      );
    total += posting.deltaCents;
    const balanceCents = account.balanceCents + posting.deltaCents;
    if (!Number.isSafeInteger(total) || !Number.isSafeInteger(balanceCents))
      return failure(
        state,
        "OVERFLOW",
        "Transaction exceeds safe integer cents.",
      );
    accounts[posting.accountId] = { ...account, balanceCents };
  }
  if (total !== 0)
    return failure(
      state,
      "INVALID_AMOUNT",
      "Transaction postings must balance to zero.",
    );

  const transaction: JournalTransaction = {
    id: `journal-${state.nextId.toString().padStart(6, "0")}`,
    minute: input.minute,
    cause: input.cause,
    requestId: input.requestId,
    postings: input.postings.map((posting) => ({ ...posting })),
  };
  const appliedRequestIds = input.appliedRequestIds ?? [input.requestId];
  if (
    new Set(appliedRequestIds).size !== appliedRequestIds.length ||
    appliedRequestIds.some((id) => !id.trim() || id.length > 120) ||
    appliedRequestIds.some((id) =>
      hasAppliedRequestId(state.appliedRequestIds, id),
    )
  )
    return failure(
      state,
      "DUPLICATE_REQUEST",
      "Applied request IDs must be unique.",
    );

  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      nextId: state.nextId + 1,
      accounts,
      journal: appendJournalTransaction(state.journal, transaction),
      appliedRequestIds: appendAppliedRequestIds(
        state.appliedRequestIds,
        appliedRequestIds,
      ),
    },
  };
}

function failure<T = never>(
  state: GameState,
  code: DomainError["code"],
  message: string,
): Result<T> {
  void state;
  return { ok: false, error: { code, message } };
}
