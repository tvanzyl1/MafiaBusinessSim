import { describe, expect, it } from "vitest";
import {
  advance,
  createInitialState,
  execute,
  validateState,
} from "../../src/engine";
import type { GameState, JournalTransaction } from "../../src/engine/types";

function archivedLoanState(): GameState {
  const created = createInitialState({
    seed: 4141,
    startingCashCents: 25_000,
    difficulty: "standard",
  });
  if (!created.ok) throw new Error(created.error.message);
  const loan = execute(created.value, {
    type: "takeLoan",
    requestId: "archive-validation-loan",
    amountCents: 2_500_000,
  });
  if (!loan.ok) throw new Error(loan.error.message);
  const progressed = advance(loan.value, 45 * 1_440);
  if (!progressed.ok) throw new Error(progressed.error.message);
  if (progressed.value.journalArchive.archivedTransactionCount === 0)
    throw new Error("Fixture did not produce archived ledger months.");
  if (progressed.value.journalArchive.pinnedTransactions.length === 0)
    throw new Error(
      "Fixture did not preserve the loan disbursement reference.",
    );
  return progressed.value;
}

type Corruption = (state: GameState) => void;

describe("M16 archive validation boundaries", () => {
  it("rejects malformed archive summaries and pinned settlement references", () => {
    const source = archivedLoanState();
    const firstMonth = source.journalArchive.months[0]!;
    const cause = Object.keys(
      firstMonth.transactionCountsByCause,
    )[0] as JournalTransaction["cause"];

    const corruptions: Array<[string, Corruption]> = [
      [
        "negative archive count",
        (state) => (state.journalArchive.archivedTransactionCount = -1),
      ],
      [
        "invalid archive minute",
        (state) => (state.journalArchive.throughMinute = Number.NaN),
      ],
      [
        "missing months array",
        (state) =>
          (state.journalArchive.months =
            null as unknown as GameState["journalArchive"]["months"]),
      ],
      [
        "missing pinned transaction array",
        (state) =>
          (state.journalArchive.pinnedTransactions =
            null as unknown as GameState["journalArchive"]["pinnedTransactions"]),
      ],
      [
        "missing opening balances",
        (state) =>
          (state.journalArchive.openingBalances =
            null as unknown as GameState["journalArchive"]["openingBalances"]),
      ],
      [
        "invalid month index",
        (state) => (state.journalArchive.months[0]!.monthIndex = Number.NaN),
      ],
      [
        "unordered month index",
        (state) => (state.journalArchive.months[0]!.monthIndex = -1),
      ],
      [
        "zero month transaction count",
        (state) => (state.journalArchive.months[0]!.transactionCount = 0),
      ],
      [
        "missing cause counts",
        (state) =>
          (state.journalArchive.months[0]!.transactionCountsByCause =
            null as unknown as GameState["journalArchive"]["months"][number]["transactionCountsByCause"]),
      ],
      [
        "missing monthly totals",
        (state) =>
          (state.journalArchive.months[0]!.postingTotals =
            null as unknown as GameState["journalArchive"]["months"][number]["postingTotals"]),
      ],
      [
        "missing per-cause totals",
        (state) =>
          (state.journalArchive.months[0]!.postingTotalsByCause =
            null as unknown as GameState["journalArchive"]["months"][number]["postingTotalsByCause"]),
      ],
      [
        "invalid cause count",
        (state) =>
          (state.journalArchive.months[0]!.transactionCountsByCause[cause] = 0),
      ],
      [
        "unbalanced monthly totals",
        (state) =>
          (state.journalArchive.months[0]!.postingTotals[
            "account.player.cash"
          ] =
            (state.journalArchive.months[0]!.postingTotals[
              "account.player.cash"
            ] ?? 0) + 1),
      ],
      [
        "unbalanced cause totals",
        (state) =>
          (state.journalArchive.months[0]!.postingTotalsByCause[cause] = {}),
      ],
      [
        "cause total without count",
        (state) =>
          (state.journalArchive.months[0]!.postingTotalsByCause[
            "unknown-cause" as JournalTransaction["cause"]
          ] = {}),
      ],
      [
        "archive count mismatch",
        (state) => (state.journalArchive.archivedTransactionCount += 1),
      ],
      [
        "invalid opening balance",
        (state) =>
          (state.journalArchive.openingBalances["account.player.cash"] =
            Number.NaN),
      ],
      [
        "opening balance mismatch",
        (state) =>
          (state.journalArchive.openingBalances["account.player.cash"] = 0),
      ],
      [
        "archive balance has empty account ID",
        (state) => (state.journalArchive.openingBalances[""] = 0),
      ],
      [
        "archive timestamp is not before current time",
        (state) => (state.journalArchive.throughMinute = state.clockMinute),
      ],
      [
        "pinned transaction has no ID",
        (state) => (state.journalArchive.pinnedTransactions[0]!.id = ""),
      ],
      [
        "pinned transaction is newer than archive",
        (state) =>
          (state.journalArchive.pinnedTransactions[0]!.minute =
            state.journalArchive.throughMinute + 1),
      ],
      [
        "pinned transaction has an unknown account",
        (state) =>
          (state.journalArchive.pinnedTransactions[0]!.postings[0]!.accountId =
            "account.unknown"),
      ],
      [
        "pinned transaction has an invalid amount",
        (state) =>
          (state.journalArchive.pinnedTransactions[0]!.postings[0]!.deltaCents =
            Number.NaN),
      ],
      [
        "pinned transaction does not balance",
        (state) =>
          (state.journalArchive.pinnedTransactions[0]!.postings[0]!.deltaCents += 1),
      ],
    ];

    for (const [label, corrupt] of corruptions) {
      const candidate = structuredClone(source);
      corrupt(candidate);
      expect(validateState(candidate).ok, label).toBe(false);
    }
  });
});
