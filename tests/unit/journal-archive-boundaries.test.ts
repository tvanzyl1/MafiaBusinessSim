import { describe, expect, it } from "vitest";
import { createInitialState } from "../../src/engine";
import {
  compactJournalArchive,
  findArchivedTransaction,
  JOURNAL_RETENTION_MINUTES,
} from "../../src/engine/journalArchive";
import type { ArchivedLedgerMonth, GameState } from "../../src/engine/types";

function initial(): GameState {
  const result = createInitialState({ seed: 144, startingCashCents: 10_000 });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function existingMonth(
  overrides: Partial<ArchivedLedgerMonth> = {},
): ArchivedLedgerMonth {
  return {
    monthIndex: 0,
    transactionCount: 1,
    transactionCountsByCause: { opening_balance: 1 },
    postingTotals: {},
    postingTotalsByCause: { opening_balance: {} },
    ...overrides,
  };
}

describe("M16 journal archive boundaries", () => {
  it("keeps current transactions and skips work before the retention horizon", () => {
    const state = initial();
    expect(compactJournalArchive(state)).toEqual({ ok: true, value: state });
    state.clockMinute = JOURNAL_RETENTION_MINUTES + 1;
    state.journal = state.journal.map((entry) => ({ ...entry, minute: 2 }));
    expect(compactJournalArchive(state)).toEqual({ ok: true, value: state });
  });

  it("returns overflow atomically when archive totals exceed safe integers", () => {
    const overflows: Array<(state: GameState) => void> = [
      (state) =>
        (state.journalArchive.archivedTransactionCount =
          Number.MAX_SAFE_INTEGER),
      (state) => {
        state.journalArchive.months = [
          existingMonth({ transactionCount: Number.MAX_SAFE_INTEGER }),
        ];
      },
      (state) => {
        state.journalArchive.months = [
          existingMonth({
            transactionCountsByCause: {
              opening_balance: Number.MAX_SAFE_INTEGER,
            },
          }),
        ];
      },
      (state) => {
        state.journalArchive.openingBalances["account.player.cash"] =
          Number.MAX_SAFE_INTEGER;
      },
      (state) => {
        state.journalArchive.months = [
          existingMonth({
            postingTotals: { "account.player.cash": Number.MAX_SAFE_INTEGER },
          }),
        ];
      },
    ];
    for (const corrupt of overflows) {
      const state = initial();
      state.clockMinute = JOURNAL_RETENTION_MINUTES + 1;
      corrupt(state);
      const originalJournal = structuredClone(state.journal);
      expect(compactJournalArchive(state)).toMatchObject({
        ok: false,
        error: { code: "OVERFLOW" },
      });
      expect(state.journal).toEqual(originalJournal);
    }
  });

  it("finds live and pinned transactions, and prunes unreferenced request IDs", () => {
    const state = initial();
    const live = state.journal[0]!;
    expect(findArchivedTransaction(state, live.id)).toBe(live);
    expect(findArchivedTransaction(state, "missing")).toBeUndefined();
    const pinned = structuredClone(live);
    pinned.id = "pinned-ledger-entry";
    state.journalArchive.pinnedTransactions.push(pinned);
    expect(findArchivedTransaction(state, pinned.id)).toEqual(pinned);

    state.appliedRequestIds.push(
      ...Array.from({ length: 4_100 }, (_, i) => `old-${i}`),
    );
    state.appliedRequestIds.push(
      "retained-personal-settlement",
      "retained-workforce-settlement",
      "retained-event-settlement",
      "retained-development-settlement",
    );
    state.personal.operations.push(
      { settlementId: null } as (typeof state.personal.operations)[number],
      {
        settlementId: "retained-personal-settlement",
      } as (typeof state.personal.operations)[number],
    );
    state.workforceState.operations.push(
      {
        settlementId: null,
      } as (typeof state.workforceState.operations)[number],
      {
        settlementId: "retained-workforce-settlement",
      } as (typeof state.workforceState.operations)[number],
    );
    state.eventSystem.events.push(
      { settlementId: null } as (typeof state.eventSystem.events)[number],
      {
        settlementId: "retained-event-settlement",
      } as (typeof state.eventSystem.events)[number],
    );
    state.territoryState.developmentProjects.push(
      {
        settlementId: null,
      } as (typeof state.territoryState.developmentProjects)[number],
      {
        settlementId: "retained-development-settlement",
      } as (typeof state.territoryState.developmentProjects)[number],
    );
    state.clockMinute = JOURNAL_RETENTION_MINUTES + 1;
    const compacted = compactJournalArchive(state);
    expect(compacted.ok).toBe(true);
    if (compacted.ok) {
      expect(compacted.value.appliedRequestIds).toContain(
        "system.opening_balance",
      );
      expect(compacted.value.appliedRequestIds).not.toContain("old-0");
      expect(compacted.value.appliedRequestIds).toContain(
        "retained-personal-settlement",
      );
      expect(compacted.value.appliedRequestIds).toContain(
        "retained-workforce-settlement",
      );
      expect(compacted.value.appliedRequestIds).toContain(
        "retained-event-settlement",
      );
      expect(compacted.value.appliedRequestIds).toContain(
        "retained-development-settlement",
      );
    }
  });
});
