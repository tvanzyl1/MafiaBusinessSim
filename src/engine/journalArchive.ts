import type {
  ArchivedLedgerMonth,
  GameState,
  JournalTransaction,
  Result,
} from "./types";

export const JOURNAL_RETENTION_MINUTES = 30 * 1_440;
export const APPLIED_REQUEST_ID_RETENTION = 4_096;

export function findArchivedTransaction(
  state: GameState,
  transactionId: string,
): JournalTransaction | undefined {
  return (
    state.journal.find((entry) => entry.id === transactionId) ??
    state.journalArchive.pinnedTransactions.find(
      (entry) => entry.id === transactionId,
    )
  );
}

export function compactJournalArchive(state: GameState): Result<GameState> {
  const cutoffMinute = state.clockMinute - JOURNAL_RETENTION_MINUTES;
  if (cutoffMinute <= 0) return { ok: true, value: state };
  const archived = state.journal.filter(
    (transaction) => transaction.minute < cutoffMinute,
  );
  if (archived.length === 0) return { ok: true, value: state };

  const referencedTransactionIds = new Set([
    ...state.campaignState.completions.map(
      (completion) => completion.rewardTransactionId,
    ),
    ...state.loanState.loans.map((loan) => loan.disbursementTransactionId),
  ]);
  const pinnedTransactions = [...state.journalArchive.pinnedTransactions];
  const pinnedIds = new Set(
    pinnedTransactions.map((transaction) => transaction.id),
  );
  for (const transaction of archived) {
    if (
      referencedTransactionIds.has(transaction.id) &&
      !pinnedIds.has(transaction.id)
    ) {
      pinnedTransactions.push(transaction);
      pinnedIds.add(transaction.id);
    }
  }

  const months = new Map<number, ArchivedLedgerMonth>(
    state.journalArchive.months.map((month) => [
      month.monthIndex,
      cloneMonth(month),
    ]),
  );
  const openingBalances = { ...state.journalArchive.openingBalances };
  let throughMinute = state.journalArchive.throughMinute;
  for (const transaction of archived) {
    const monthIndex = Math.floor(transaction.minute / (30 * 1_440));
    let month = months.get(monthIndex);
    if (!month) {
      month = {
        monthIndex,
        transactionCount: 0,
        transactionCountsByCause: {},
        postingTotals: {},
        postingTotalsByCause: {},
      };
      months.set(monthIndex, month);
    }
    if (
      !addSafe(
        month.transactionCount,
        1,
        (next) => (month!.transactionCount = next),
      )
    )
      return overflow();
    const causeCount = month.transactionCountsByCause[transaction.cause] ?? 0;
    if (
      !addSafe(causeCount, 1, (next) => {
        month!.transactionCountsByCause[transaction.cause] = next;
      })
    )
      return overflow();
    let causeTotals = month.postingTotalsByCause[transaction.cause];
    if (!causeTotals) {
      causeTotals = {};
      month.postingTotalsByCause[transaction.cause] = causeTotals;
    }
    for (const posting of transaction.postings) {
      if (
        !addRecord(openingBalances, posting.accountId, posting.deltaCents) ||
        !addRecord(
          month.postingTotals,
          posting.accountId,
          posting.deltaCents,
        ) ||
        !addRecord(causeTotals, posting.accountId, posting.deltaCents)
      )
        return overflow();
    }
    throughMinute = Math.max(throughMinute, transaction.minute);
  }

  const archivedTransactionCount =
    state.journalArchive.archivedTransactionCount + archived.length;
  if (!Number.isSafeInteger(archivedTransactionCount)) return overflow();
  const retainedRequestIds = pruneRequestIds(
    state,
    archived,
    pinnedTransactions,
  );
  return {
    ok: true,
    value: {
      ...state,
      journal: state.journal.filter(
        (transaction) => transaction.minute >= cutoffMinute,
      ),
      journalArchive: {
        archivedTransactionCount,
        throughMinute,
        openingBalances,
        months: [...months.values()].sort(
          (a, b) => a.monthIndex - b.monthIndex,
        ),
        pinnedTransactions,
      },
      appliedRequestIds: retainedRequestIds,
    },
  };
}

function pruneRequestIds(
  state: GameState,
  newlyArchived: JournalTransaction[],
  pinnedTransactions: JournalTransaction[],
): string[] {
  const keep = new Set(
    state.appliedRequestIds.slice(-APPLIED_REQUEST_ID_RETENTION),
  );
  for (const requestId of state.appliedRequestIds) {
    if (requestId.startsWith("system.")) keep.add(requestId);
  }
  for (const transaction of pinnedTransactions) keep.add(transaction.requestId);
  for (const transaction of newlyArchived) {
    if (transaction.requestId.startsWith("system."))
      keep.add(transaction.requestId);
  }
  for (const operation of state.personal.operations) {
    if (operation.settlementId) keep.add(operation.settlementId);
  }
  for (const operation of state.workforceState.operations) {
    if (operation.settlementId) keep.add(operation.settlementId);
  }
  for (const event of state.eventSystem.events) {
    if (event.settlementId) keep.add(event.settlementId);
  }
  for (const project of state.territoryState.developmentProjects) {
    if (project.settlementId) keep.add(project.settlementId);
  }
  return state.appliedRequestIds.filter((requestId) => keep.has(requestId));
}

function cloneMonth(month: ArchivedLedgerMonth): ArchivedLedgerMonth {
  return {
    ...month,
    transactionCountsByCause: { ...month.transactionCountsByCause },
    postingTotals: { ...month.postingTotals },
    postingTotalsByCause: Object.fromEntries(
      Object.entries(month.postingTotalsByCause).map(([cause, totals]) => [
        cause,
        { ...totals },
      ]),
    ),
  };
}

function addRecord(
  record: Record<string, number>,
  key: string,
  delta: number,
): boolean {
  return addSafe(record[key] ?? 0, delta, (next) => (record[key] = next));
}

function addSafe(
  current: number,
  delta: number,
  set: (next: number) => void,
): boolean {
  const next = current + delta;
  if (!Number.isSafeInteger(next)) return false;
  set(next);
  return true;
}

function overflow(): Result<GameState> {
  return {
    ok: false,
    error: {
      code: "OVERFLOW",
      message: "Journal archive totals exceed safe integer bounds.",
    },
  };
}
