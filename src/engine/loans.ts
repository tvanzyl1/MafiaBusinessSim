import { recordLedgerTransaction } from "./ledger";
import { hasAppliedRequestId } from "./workingCollections";
import { findArchivedTransaction } from "./journalArchive";
import { currentOwnedPropertyValueCents } from "./marketPricing";
import type {
  GameState,
  LoanCommand,
  LoanInstallmentTask,
  LoanInstance,
  Result,
} from "./types";

export const LOAN_MAX_PRINCIPAL_CENTS = 2_500_000;
export const LOAN_APR_BPS = 1_200;
export const LOAN_INSTALLMENT_COUNT = 12;
export const LOAN_MONTH_MINUTES = 30 * 1_440;
export const LOAN_PAYMENT_PHASE = 4;

export type LoanInstallmentBreakdown = {
  principalCents: number;
  interestCents: number;
  totalCents: number;
};

export function getLoanInstallmentBreakdown(
  loan: LoanInstance,
): LoanInstallmentBreakdown | null {
  const remainingInstallments =
    LOAN_INSTALLMENT_COUNT - loan.installmentsProcessed;
  if (remainingInstallments <= 0) return null;
  const principalCents = Math.min(
    loan.outstandingPrincipalCents,
    Math.ceil(loan.outstandingPrincipalCents / remainingInstallments),
  );
  const interestCents = Math.round(
    (loan.outstandingPrincipalCents * LOAN_APR_BPS) / 120_000,
  );
  const totalCents = principalCents + interestCents;
  if (
    !Number.isSafeInteger(principalCents) ||
    !Number.isSafeInteger(interestCents) ||
    !Number.isSafeInteger(totalCents)
  )
    return null;
  return { principalCents, interestCents, totalCents };
}

const CASH_ACCOUNT = "account.player.cash";
const LIABILITY_ACCOUNT = "account.player.loan_liability";
const ARREARS_ACCOUNT = "account.player.loan_arrears";
const INTEREST_ACCOUNT = "account.expense.loan_interest";

export function executeLoanCommand(
  state: GameState,
  command: LoanCommand,
): Result<GameState> {
  if (!validRequestId(command.requestId))
    return failure("INVALID_REQUEST_ID", "Request ID is invalid.");
  if (hasAppliedRequestId(state.appliedRequestIds, command.requestId))
    return failure("DUPLICATE_REQUEST", "Request ID has already been applied.");
  return command.type === "takeLoan"
    ? takeLoan(state, command)
    : payLoanArrears(state, command);
}

function takeLoan(
  state: GameState,
  command: Extract<LoanCommand, { type: "takeLoan" }>,
): Result<GameState> {
  if (
    !Number.isSafeInteger(command.amountCents) ||
    command.amountCents <= 0 ||
    command.amountCents > LOAN_MAX_PRINCIPAL_CENTS
  )
    return failure(
      "INVALID_AMOUNT",
      "Loan amount must be positive and no more than $25,000.",
    );
  if (state.loanState.loans.some((loan) => loan.status === "active"))
    return failure(
      "INVALID_OPERATION",
      "Repay the active loan before borrowing again.",
    );
  const dueMinute = state.clockMinute + LOAN_MONTH_MINUTES;
  if (!Number.isSafeInteger(dueMinute))
    return failure("OVERFLOW", "Loan payment date exceeds safe game minutes.");
  const loanId = `loan-${state.loanState.nextLoanNumber.toString().padStart(6, "0")}`;
  const transaction = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "loan_disbursement",
    postings: [
      { accountId: CASH_ACCOUNT, deltaCents: command.amountCents },
      { accountId: LIABILITY_ACCOUNT, deltaCents: -command.amountCents },
    ],
  });
  if (!transaction.ok) return transaction;
  const task: LoanInstallmentTask = {
    id: taskId(transaction.value.nextId),
    dueMinute,
    phase: LOAN_PAYMENT_PHASE,
    kind: "loan_installment",
    loanId,
    installmentNumber: 1,
  };
  const loan: LoanInstance = {
    loanId,
    principalCents: command.amountCents,
    outstandingPrincipalCents: command.amountCents,
    arrearsCents: 0,
    installmentsProcessed: 0,
    startedMinute: state.clockMinute,
    nextPaymentMinute: dueMinute,
    disbursementTransactionId: transaction.value.journal.at(-1)!.id,
    status: "active",
  };
  return {
    ok: true,
    value: {
      ...transaction.value,
      revision: state.revision + 1,
      nextId: transaction.value.nextId + 1,
      loanState: {
        ...state.loanState,
        nextLoanNumber: state.loanState.nextLoanNumber + 1,
        loans: [...state.loanState.loans, loan],
      },
      scheduledTasks: [...state.scheduledTasks, task],
    },
  };
}

function payLoanArrears(
  state: GameState,
  command: Extract<LoanCommand, { type: "payLoanArrears" }>,
): Result<GameState> {
  if (!Number.isSafeInteger(command.amountCents) || command.amountCents <= 0)
    return failure("INVALID_AMOUNT", "Arrears payment must be positive cents.");
  const loan = state.loanState.loans.find(
    (entry) => entry.loanId === command.loanId && entry.status === "active",
  );
  if (!loan || command.amountCents > loan.arrearsCents)
    return failure("INVALID_OPERATION", "Loan arrears amount is unavailable.");
  const cash = state.accounts[CASH_ACCOUNT];
  if (!cash || cash.balanceCents < command.amountCents)
    return failure("INSUFFICIENT_FUNDS", "There is not enough available cash.");
  const transaction = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "loan_arrears_payment",
    postings: [
      { accountId: CASH_ACCOUNT, deltaCents: -command.amountCents },
      { accountId: ARREARS_ACCOUNT, deltaCents: command.amountCents },
    ],
  });
  if (!transaction.ok) return transaction;
  const loans = state.loanState.loans.map((entry) => {
    if (entry.loanId !== loan.loanId) return entry;
    const arrearsCents = entry.arrearsCents - command.amountCents;
    return {
      ...entry,
      arrearsCents,
      status:
        arrearsCents === 0 && entry.outstandingPrincipalCents === 0
          ? ("paid" as const)
          : entry.status,
    };
  });
  return {
    ok: true,
    value: {
      ...transaction.value,
      revision: state.revision + 1,
      loanState: { ...state.loanState, loans },
    },
  };
}

export function settleLoanInstallmentTask(
  state: GameState,
  task: LoanInstallmentTask,
): Result<GameState> {
  const loan = state.loanState.loans.find(
    (entry) => entry.loanId === task.loanId,
  );
  if (
    !loan ||
    loan.status !== "active" ||
    loan.nextPaymentMinute !== task.dueMinute ||
    loan.installmentsProcessed + 1 !== task.installmentNumber ||
    task.installmentNumber < 1 ||
    task.installmentNumber > LOAN_INSTALLMENT_COUNT
  )
    return failure(
      "INVALID_TASK",
      "Loan installment task is stale or invalid.",
    );
  const installment = getLoanInstallmentBreakdown(loan);
  if (!installment)
    return failure("OVERFLOW", "Loan installment exceeds safe cents.");
  const { principalCents: principalDue, interestCents: interestDue } =
    installment;
  const installmentCents = installment.totalCents;

  const cash = state.accounts[CASH_ACCOUNT];
  if (!cash)
    return failure("INVALID_ACCOUNT", "Player cash account is missing.");
  const canPay = cash.balanceCents >= installmentCents;
  const postings = canPay
    ? [
        { accountId: CASH_ACCOUNT, deltaCents: -installmentCents },
        { accountId: LIABILITY_ACCOUNT, deltaCents: principalDue },
        { accountId: INTEREST_ACCOUNT, deltaCents: interestDue },
      ]
    : [
        { accountId: LIABILITY_ACCOUNT, deltaCents: principalDue },
        { accountId: ARREARS_ACCOUNT, deltaCents: -installmentCents },
        { accountId: INTEREST_ACCOUNT, deltaCents: interestDue },
      ];
  const transaction = recordLedgerTransaction(state, {
    requestId: `loan:${loan.loanId}:installment:${task.installmentNumber}`,
    minute: task.dueMinute,
    cause: canPay ? "loan_installment" : "loan_installment_missed",
    postings,
  });
  if (!transaction.ok) return transaction;
  const installmentsProcessed = task.installmentNumber;
  const nextPaymentMinute =
    installmentsProcessed < LOAN_INSTALLMENT_COUNT
      ? task.dueMinute + LOAN_MONTH_MINUTES
      : null;
  if (nextPaymentMinute !== null && !Number.isSafeInteger(nextPaymentMinute))
    return failure("OVERFLOW", "Next loan payment exceeds safe game minutes.");
  const outstandingPrincipalCents =
    loan.outstandingPrincipalCents - principalDue;
  const arrearsCents = loan.arrearsCents + (canPay ? 0 : installmentCents);
  const status =
    outstandingPrincipalCents === 0 && arrearsCents === 0 ? "paid" : "active";
  const updated: LoanInstance = {
    ...loan,
    outstandingPrincipalCents,
    arrearsCents,
    installmentsProcessed,
    nextPaymentMinute,
    status,
  };
  const remainingTasks = transaction.value.scheduledTasks.filter(
    (entry) => entry.id !== task.id,
  );
  const nextTask =
    nextPaymentMinute === null
      ? []
      : [
          {
            id: taskId(transaction.value.nextId),
            dueMinute: nextPaymentMinute,
            phase: task.phase,
            kind: "loan_installment" as const,
            loanId: loan.loanId,
            installmentNumber: installmentsProcessed + 1,
          },
        ];
  return {
    ok: true,
    value: {
      ...transaction.value,
      revision: state.revision + 1,
      ...(nextTask.length > 0 ? { nextId: transaction.value.nextId + 1 } : {}),
      loanState: {
        ...state.loanState,
        loans: state.loanState.loans.map((entry) =>
          entry.loanId === loan.loanId ? updated : entry,
        ),
      },
      scheduledTasks: [...remainingTasks, ...nextTask],
    },
  };
}

export function validateLoanState(state: GameState): boolean {
  const loanState = state.loanState;
  if (
    !loanState ||
    !Array.isArray(loanState.loans) ||
    !Number.isSafeInteger(loanState.nextLoanNumber) ||
    loanState.nextLoanNumber < 1
  )
    return false;
  const ids = new Set<string>();
  let liabilityCents = 0;
  let arrearsCents = 0;
  const expectedTasks = new Map<string, LoanInstance>();
  for (const loan of loanState.loans) {
    const transaction = findArchivedTransaction(
      state,
      loan.disbursementTransactionId,
    );
    if (
      ids.has(loan.loanId) ||
      !/^loan-\d{6,}$/.test(loan.loanId) ||
      !Number.isSafeInteger(loan.principalCents) ||
      loan.principalCents <= 0 ||
      loan.principalCents > LOAN_MAX_PRINCIPAL_CENTS ||
      !Number.isSafeInteger(loan.outstandingPrincipalCents) ||
      loan.outstandingPrincipalCents < 0 ||
      loan.outstandingPrincipalCents > loan.principalCents ||
      !Number.isSafeInteger(loan.arrearsCents) ||
      loan.arrearsCents < 0 ||
      !Number.isSafeInteger(loan.installmentsProcessed) ||
      loan.installmentsProcessed < 0 ||
      loan.installmentsProcessed > LOAN_INSTALLMENT_COUNT ||
      !Number.isSafeInteger(loan.startedMinute) ||
      loan.startedMinute < 0 ||
      loan.startedMinute > state.clockMinute ||
      !transaction ||
      transaction.cause !== "loan_disbursement" ||
      !hasAppliedRequestId(state.appliedRequestIds, transaction.requestId) ||
      !transaction.postings.some(
        (posting) =>
          posting.accountId === CASH_ACCOUNT &&
          posting.deltaCents === loan.principalCents,
      ) ||
      !transaction.postings.some(
        (posting) =>
          posting.accountId === LIABILITY_ACCOUNT &&
          posting.deltaCents === -loan.principalCents,
      )
    )
      return false;
    ids.add(loan.loanId);
    liabilityCents += loan.outstandingPrincipalCents;
    arrearsCents += loan.arrearsCents;
    if (
      !Number.isSafeInteger(liabilityCents) ||
      !Number.isSafeInteger(arrearsCents)
    )
      return false;
    const fullyPaid =
      loan.outstandingPrincipalCents === 0 && loan.arrearsCents === 0;
    if ((loan.status === "paid") !== fullyPaid) return false;
    const shouldHaveTask =
      loan.status === "active" &&
      loan.installmentsProcessed < LOAN_INSTALLMENT_COUNT;
    if (shouldHaveTask) {
      if (
        !Number.isSafeInteger(loan.nextPaymentMinute) ||
        loan.nextPaymentMinute! <= state.clockMinute
      )
        return false;
      expectedTasks.set(loan.loanId, loan);
    } else if (loan.nextPaymentMinute !== null) return false;
  }
  const loanTasks = state.scheduledTasks.filter(
    (task) => task.kind === "loan_installment",
  );
  if (
    loanTasks.length !== expectedTasks.size ||
    loanTasks.some((task) => {
      const loan = expectedTasks.get(task.loanId);
      return (
        !loan ||
        task.dueMinute !== loan.nextPaymentMinute ||
        task.installmentNumber !== loan.installmentsProcessed + 1
      );
    })
  )
    return false;
  const activeLoans = loanState.loans.filter(
    (loan) => loan.status === "active",
  );
  return (
    activeLoans.length <= 1 &&
    state.accounts[LIABILITY_ACCOUNT]?.balanceCents === -liabilityCents &&
    state.accounts[ARREARS_ACCOUNT]?.balanceCents === -arrearsCents
  );
}

export type FinancialReport = {
  gameMonth: number;
  monthStartMinute: number;
  endingCashCents: number;
  operatingRevenueCents: number;
  operatingExpenseCents: number;
  interestExpenseCents: number;
  operatingProfitCents: number;
  cashFlowCents: number;
  assetValueCents: number;
  loanPrincipalCents: number;
  loanArrearsCents: number;
  otherArrearsCents: number;
  estimatedNetWorthCents: number;
};

export function getFinancialReport(state: GameState): FinancialReport {
  const gameMonth = Math.floor(state.clockMinute / LOAN_MONTH_MINUTES) + 1;
  const monthStartMinute = (gameMonth - 1) * LOAN_MONTH_MINUTES;
  const playerBusinessCashIds = new Set(
    state.businessState.businesses
      .filter((business) => business.ownerId === state.playerId)
      .map((business) => `account.business.cash.${business.businessId}`),
  );
  let operatingRevenueCents = 0;
  let operatingExpenseCents = 0;
  let interestExpenseCents = 0;
  let cashFlowCents = 0;
  for (const transaction of state.journal) {
    if (
      transaction.minute < monthStartMinute ||
      transaction.minute > state.clockMinute
    )
      continue;
    for (const posting of transaction.postings) {
      if (posting.accountId === "account.expense.business_revenue")
        operatingRevenueCents -= posting.deltaCents;
      if (
        transaction.cause === "job_payment" &&
        posting.accountId === CASH_ACCOUNT
      )
        operatingRevenueCents += posting.deltaCents;
      if (
        transaction.cause === "property_rent_income" &&
        posting.accountId === CASH_ACCOUNT
      )
        operatingRevenueCents += posting.deltaCents;
      if (
        posting.accountId.startsWith("account.expense.") &&
        posting.accountId !== INTEREST_ACCOUNT &&
        posting.accountId !== "account.expense.business_revenue"
      )
        operatingExpenseCents += posting.deltaCents;
      if (posting.accountId === INTEREST_ACCOUNT) {
        interestExpenseCents += posting.deltaCents;
      }
      if (
        posting.accountId === CASH_ACCOUNT ||
        playerBusinessCashIds.has(posting.accountId)
      )
        cashFlowCents += posting.deltaCents;
    }
  }
  const loanPrincipalCents = state.loanState.loans.reduce(
    (sum, loan) => sum + loan.outstandingPrincipalCents,
    0,
  );
  const loanArrearsCents = state.loanState.loans.reduce(
    (sum, loan) => sum + loan.arrearsCents,
    0,
  );
  const otherArrearsCents = [
    "account.player.arrears",
    "account.player.property_arrears",
    "account.player.business_arrears",
    "account.player.payroll_arrears",
  ].reduce(
    (sum, accountId) =>
      sum + Math.max(0, -(state.accounts[accountId]?.balanceCents ?? 0)),
    0,
  );
  const assetValueCents =
    [
      "account.asset.vehicles",
      "account.asset.business_equipment",
      "account.asset.business_inventory",
      "account.asset.lease_deposits",
      "account.asset.property_rent_receivable",
      "account.asset.property_tenant_deposit_escrow",
    ].reduce(
      (sum, accountId) => sum + (state.accounts[accountId]?.balanceCents ?? 0),
      0,
    ) +
    state.realEstate.properties
      .filter((property) => property.ownerId === state.playerId)
      .reduce(
        (sum, property) =>
          sum + currentOwnedPropertyValueCents(state, property),
        0,
      );
  const tenantDepositLiabilityCents = Math.max(
    0,
    -(
      state.accounts["account.liability.property_tenant_deposits"]
        ?.balanceCents ?? 0
    ),
  );
  const endingCashCents =
    state.accounts[CASH_ACCOUNT]!.balanceCents +
    [...playerBusinessCashIds].reduce(
      (sum, accountId) => sum + (state.accounts[accountId]?.balanceCents ?? 0),
      0,
    );
  const operatingProfitCents = operatingRevenueCents - operatingExpenseCents;
  return {
    gameMonth,
    monthStartMinute,
    endingCashCents,
    operatingRevenueCents,
    operatingExpenseCents,
    interestExpenseCents,
    operatingProfitCents,
    cashFlowCents,
    assetValueCents,
    loanPrincipalCents,
    loanArrearsCents,
    otherArrearsCents,
    estimatedNetWorthCents:
      endingCashCents +
      assetValueCents -
      tenantDepositLiabilityCents -
      loanPrincipalCents -
      loanArrearsCents -
      otherArrearsCents,
  };
}

function taskId(nextId: number): string {
  return `task-${nextId.toString().padStart(6, "0")}`;
}

function validRequestId(requestId: string): boolean {
  return (
    typeof requestId === "string" &&
    requestId.trim().length > 0 &&
    requestId.length <= 120
  );
}

function failure<T = never>(
  code:
    | "INVALID_REQUEST_ID"
    | "DUPLICATE_REQUEST"
    | "INVALID_AMOUNT"
    | "INVALID_OPERATION"
    | "INSUFFICIENT_FUNDS"
    | "INVALID_ACCOUNT"
    | "INVALID_TASK"
    | "OVERFLOW",
  message: string,
): Result<T> {
  return { ok: false, error: { code, message } };
}
