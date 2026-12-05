import { describe, expect, it } from "vitest";
import {
  advance,
  createInitialState,
  execute,
  getFinancialReport,
  validateState,
} from "../../src/engine";
import { LOAN_APR_BPS, LOAN_MONTH_MINUTES } from "../../src/engine";
import type { GameState } from "../../src/engine";

function initial(cashCents: number): GameState {
  const result = createInitialState({
    seed: 8128,
    startingCashCents: cashCents,
    playerName: "Loan Test",
  });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function issue(state: GameState, data: Record<string, unknown>): GameState {
  const result = execute(state, {
    ...data,
    requestId: `loan-test:${state.revision}:${String(data.type)}`,
  } as Parameters<typeof execute>[1]);
  if (!result.ok)
    throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}

describe("M14 loans and finance", () => {
  it("disburses once, charges monthly interest on outstanding principal and schedules the next payment", () => {
    const start = initial(10_000_000);
    const borrowed = issue(start, { type: "takeLoan", amountCents: 100_000 });
    expect(borrowed.accounts["account.player.cash"]!.balanceCents).toBe(
      start.accounts["account.player.cash"]!.balanceCents + 100_000,
    );
    expect(
      borrowed.accounts["account.player.loan_liability"]!.balanceCents,
    ).toBe(-100_000);
    const duplicate = execute(borrowed, {
      type: "takeLoan",
      requestId: "loan-test:duplicate",
      amountCents: 100_000,
    });
    expect(duplicate).toMatchObject({ ok: false });

    const beforeDue = advance(borrowed, LOAN_MONTH_MINUTES - 1);
    expect(beforeDue.ok).toBe(true);
    if (!beforeDue.ok) return;
    expect(beforeDue.value.loanState.loans[0]!.installmentsProcessed).toBe(0);
    const due = advance(beforeDue.value, LOAN_MONTH_MINUTES);
    expect(due.ok).toBe(true);
    if (!due.ok) return;
    const loan = due.value.loanState.loans[0]!;
    expect(loan.installmentsProcessed).toBe(1);
    expect(loan.outstandingPrincipalCents).toBe(91_666);
    expect(loan.nextPaymentMinute).toBe(2 * LOAN_MONTH_MINUTES);
    expect(
      due.value.journal.some(
        (transaction) =>
          transaction.cause === "loan_installment" &&
          transaction.postings.some(
            (posting) =>
              posting.accountId === "account.expense.loan_interest" &&
              posting.deltaCents ===
                Math.round((100_000 * LOAN_APR_BPS) / 120_000),
          ),
      ),
    ).toBe(true);
    expect(validateState(due.value).ok).toBe(true);
    const report = getFinancialReport(due.value);
    expect(report.loanPrincipalCents).toBe(91_666);
    expect(report.interestExpenseCents).toBe(1_000);
    expect(report.estimatedNetWorthCents).toBeGreaterThan(0);
  });

  it("bounds principal, permits one active loan, and preserves insufficient-cash atomicity", () => {
    const state = initial(1_000_000);
    const oversized = execute(state, {
      type: "takeLoan",
      requestId: "loan-test:too-large",
      amountCents: 2_500_001,
    });
    expect(oversized).toMatchObject({ ok: false });
    const borrowed = issue(state, { type: "takeLoan", amountCents: 100_000 });
    const second = execute(borrowed, {
      type: "takeLoan",
      requestId: "loan-test:second",
      amountCents: 1,
    });
    expect(second).toMatchObject({ ok: false });
    const unchanged = execute(borrowed, {
      type: "payLoanArrears",
      requestId: "loan-test:invalid-pay",
      loanId: borrowed.loanState.loans[0]!.loanId,
      amountCents: 1,
    });
    expect(unchanged).toMatchObject({ ok: false });
    expect(validateState(borrowed).ok).toBe(true);
  });

  it("records missed installments as non-compounding arrears and allows recovery without overdraft", () => {
    let state = issue(initial(50_000), {
      type: "takeLoan",
      amountCents: 50_000,
    });
    const due = advance(state, LOAN_MONTH_MINUTES);
    expect(due.ok).toBe(true);
    if (!due.ok) return;
    state = due.value;
    const loan = state.loanState.loans[0]!;
    expect(
      state.accounts["account.player.cash"]!.balanceCents,
    ).toBeGreaterThanOrEqual(0);
    expect(loan.arrearsCents).toBeGreaterThan(0);
    expect(state.accounts["account.player.loan_arrears"]!.balanceCents).toBe(
      -loan.arrearsCents,
    );
    expect(
      state.journal.some(
        (transaction) => transaction.cause === "loan_installment_missed",
      ),
    ).toBe(true);
    const unpaid = execute(state, {
      type: "payLoanArrears",
      requestId: "loan-test:empty-pay",
      loanId: loan.loanId,
      amountCents: loan.arrearsCents,
    });
    expect(unpaid).toMatchObject({
      ok: false,
      error: { code: "INSUFFICIENT_FUNDS" },
    });
    expect(unpaid.ok ? unpaid.value : state).toBe(state);

    state = issue(state, {
      type: "scheduleCredit",
      dueMinute: state.clockMinute + 1,
      phase: 0,
      accountId: "account.player.cash",
      amountCents: loan.arrearsCents,
    });
    const credit = advance(state, state.clockMinute + 1);
    expect(credit.ok).toBe(true);
    if (!credit.ok) return;
    const cashAfterCredit =
      credit.value.accounts["account.player.cash"]!.balanceCents;
    state = issue(credit.value, {
      type: "payLoanArrears",
      loanId: loan.loanId,
      amountCents: loan.arrearsCents,
    });
    expect(state.loanState.loans[0]!.arrearsCents).toBe(0);
    expect(state.accounts["account.player.cash"]!.balanceCents).toBe(
      cashAfterCredit - loan.arrearsCents,
    );
    expect(validateState(state).ok).toBe(true);
  });
});
