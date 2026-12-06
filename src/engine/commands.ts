import type {
  DomainError,
  GameState,
  JournalTransaction,
  Result,
  ScheduleCreditCommand,
  TransferCommand,
} from "./types";
import {
  refreshJobOffers,
  settleDailyExpenseTask,
  settleOperationTask,
} from "./personal";
import {
  settlePropertyRentTask,
  settlePropertyRentClaimTask,
} from "./realEstate";
import { settleBusinessHourBatch } from "./businesses";
import { settleEmployeePayrollTask, settleSupplyRunTask } from "./workforce";
import {
  settleEventCheckTask,
  settleEventDeadlineTask,
  settleHeatRecoveryTask,
  settlePoliceClosureTask,
} from "./events";
import { settleRivalDecisionTask } from "./rivals";
import { settleTerritoryUpdateTask } from "./territory";
import { settleDevelopmentCompletionTask } from "./development";
import { settleManagementReviewTask } from "./management";
import { settleCampaignReviewTask } from "./campaign";
import { settleLoanInstallmentTask } from "./loans";
import {
  appendAppliedRequestIds,
  appendJournalTransaction,
  hasAppliedRequestId,
} from "./workingCollections";

type MutationResult = Result<GameState>;

export function transfer(
  state: GameState,
  command: TransferCommand,
): MutationResult {
  const request = validateRequest(state, command.requestId);
  if (!request.ok) return request;
  if (!isPositiveSafeInteger(command.amountCents))
    return fail(
      state,
      "INVALID_AMOUNT",
      "Transfer amount must be positive safe integer cents.",
    );
  const from = state.accounts[command.fromAccountId];
  const to = state.accounts[command.toAccountId];
  if (!from || !to || from.id === to.id)
    return fail(
      state,
      "INVALID_ACCOUNT",
      "Transfer accounts must exist and be different.",
    );
  if (from.balanceCents < command.amountCents)
    return fail(
      state,
      "INSUFFICIENT_FUNDS",
      "Transfer exceeds the source account balance.",
    );
  if (!Number.isSafeInteger(to.balanceCents + command.amountCents))
    return fail(
      state,
      "OVERFLOW",
      "Transfer would overflow the destination balance.",
    );

  const transaction: JournalTransaction = {
    id: id("journal", state.nextId),
    minute: state.clockMinute,
    cause: "transfer",
    requestId: command.requestId,
    postings: [
      { accountId: from.id, deltaCents: -command.amountCents },
      { accountId: to.id, deltaCents: command.amountCents },
    ],
  };
  return commit(state, transaction, [command.requestId]);
}

export function scheduleCredit(
  state: GameState,
  command: ScheduleCreditCommand,
): MutationResult {
  const request = validateRequest(state, command.requestId);
  if (!request.ok) return request;
  if (!isPositiveSafeInteger(command.amountCents))
    return fail(
      state,
      "INVALID_AMOUNT",
      "Scheduled credit must be positive safe integer cents.",
    );
  if (
    !Number.isSafeInteger(command.dueMinute) ||
    command.dueMinute <= state.clockMinute ||
    !Number.isSafeInteger(command.phase) ||
    command.phase < 0
  ) {
    return fail(
      state,
      "INVALID_TIME",
      "Scheduled task needs a future integer minute and a nonnegative integer phase.",
    );
  }
  const account = state.accounts[command.accountId];
  if (!account || account.id === "account.external.world")
    return fail(
      state,
      "INVALID_ACCOUNT",
      "Scheduled credit target must be a valid non-external account.",
    );

  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      nextId: state.nextId + 1,
      appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
        command.requestId,
      ]),
      scheduledTasks: [
        ...state.scheduledTasks,
        {
          id: id("task", state.nextId),
          dueMinute: command.dueMinute,
          phase: command.phase,
          kind: "credit",
          accountId: account.id,
          amountCents: command.amountCents,
        },
      ],
    },
  };
}

export function advanceTime(
  state: GameState,
  targetMinute: number,
  options: { offline?: boolean } = {},
): MutationResult {
  if (!Number.isSafeInteger(targetMinute) || targetMinute < state.clockMinute)
    return fail(
      state,
      "INVALID_TIME",
      "Target time must be an integer minute at or after the current clock.",
    );
  let draft = state;
  let settledCount = 0;
  while (true) {
    const task = draft.scheduledTasks
      .filter((entry) => entry.dueMinute <= targetMinute)
      .slice()
      .sort(
        (a, b) =>
          a.dueMinute - b.dueMinute ||
          a.phase - b.phase ||
          compareIds(a.id, b.id),
      )[0];
    if (!task) break;
    draft = { ...draft, clockMinute: task.dueMinute };
    settledCount += 1;
    if (settledCount > 100_000)
      return fail(
        state,
        "INVALID_TIME",
        "Advance exceeds the bounded scheduled-work limit.",
      );
    if (task.kind === "business_hour") {
      const batch = draft.scheduledTasks.filter(
        (entry): entry is Extract<typeof entry, { kind: "business_hour" }> =>
          entry.kind === "business_hour" && entry.dueMinute === task.dueMinute,
      );
      const settled = settleBusinessHourBatch(draft, batch);
      if (!settled.ok)
        return fail(state, settled.error.code, settled.error.message);
      draft = settled.value;
      continue;
    }
    draft = {
      ...draft,
      scheduledTasks: draft.scheduledTasks.filter(
        (entry) => entry.id !== task.id,
      ),
    };
    if (task.kind === "credit") {
      if (
        !Number.isSafeInteger(task.amountCents) ||
        task.amountCents <= 0 ||
        !draft.accounts[task.accountId]
      )
        return fail(
          state,
          "INVALID_TASK",
          `Scheduled task ${task.id} is invalid.`,
        );
      const target = draft.accounts[task.accountId];
      const external = draft.accounts["account.external.world"];
      if (
        !target ||
        !external ||
        !Number.isSafeInteger(target.balanceCents + task.amountCents) ||
        !Number.isSafeInteger(external.balanceCents - task.amountCents)
      )
        return fail(
          state,
          "OVERFLOW",
          `Scheduled task ${task.id} would overflow an account balance.`,
        );
      const tx: JournalTransaction = {
        id: id("journal", draft.nextId),
        minute: task.dueMinute,
        cause: "scheduled_credit",
        requestId: task.id,
        postings: [
          { accountId: external.id, deltaCents: -task.amountCents },
          { accountId: target.id, deltaCents: task.amountCents },
        ],
      };
      const committed = commit(draft, tx, []);
      if (!committed.ok)
        return fail(state, committed.error.code, committed.error.message);
      draft = committed.value;
      continue;
    }
    const processed =
      task.kind === "operation_completion"
        ? settleOperationTask(draft, task)
        : task.kind === "daily_expense"
          ? settleDailyExpenseTask(draft, task)
          : task.kind === "offer_refresh"
            ? refreshJobOffers(draft, task)
            : task.kind === "property_rent"
              ? settlePropertyRentTask(draft, task)
              : task.kind === "property_rent_claim_resolution"
                ? settlePropertyRentClaimTask(draft, task)
                : task.kind === "employee_payroll"
                  ? settleEmployeePayrollTask(draft, task)
                  : task.kind === "supply_run_completion"
                    ? settleSupplyRunTask(draft, task)
                    : task.kind === "event_check"
                      ? settleEventCheckTask(
                          draft,
                          task,
                          options.offline ?? false,
                        )
                      : task.kind === "event_deadline"
                        ? settleEventDeadlineTask(
                            draft,
                            task.eventId,
                            task.dueMinute,
                          )
                        : task.kind === "rival_decision"
                          ? settleRivalDecisionTask(draft, task)
                          : task.kind === "territory_update"
                            ? settleTerritoryUpdateTask(draft, task)
                            : task.kind === "development_completion"
                              ? settleDevelopmentCompletionTask(draft, task)
                              : task.kind === "heat_recovery"
                                ? settleHeatRecoveryTask(draft, task)
                                : task.kind === "management_review"
                                  ? settleManagementReviewTask(draft, task)
                                  : task.kind === "campaign_review"
                                    ? settleCampaignReviewTask(draft, task)
                                    : task.kind === "loan_installment"
                                      ? settleLoanInstallmentTask(draft, task)
                                      : settlePoliceClosureTask(draft, task);
    if (!processed.ok)
      return fail(state, processed.error.code, processed.error.message);
    draft = processed.value;
  }
  return {
    ok: true,
    value: {
      ...draft,
      revision: state.revision + 1,
      clockMinute: targetMinute,
      scheduledTasks: draft.scheduledTasks,
    },
  };
}

function commit(
  state: GameState,
  transaction: JournalTransaction,
  requestIds: string[],
): MutationResult {
  const postingTotal = transaction.postings.reduce(
    (sum, posting) => sum + posting.deltaCents,
    0,
  );
  if (!Number.isSafeInteger(postingTotal) || postingTotal !== 0)
    return fail(
      state,
      "OVERFLOW",
      "Journal postings must balance to zero safe integer cents.",
    );

  const accounts = { ...state.accounts };
  for (const posting of transaction.postings) {
    const account = accounts[posting.accountId];
    if (
      !account ||
      !Number.isSafeInteger(account.balanceCents + posting.deltaCents)
    )
      return fail(
        state,
        "OVERFLOW",
        "Journal posting would overflow an account balance.",
      );
    accounts[posting.accountId] = {
      ...account,
      balanceCents: account.balanceCents + posting.deltaCents,
    };
  }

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
        requestIds,
      ),
    },
  };
}

function validateRequest(
  state: GameState,
  requestId: string,
): MutationResult | { ok: true } {
  if (!requestId.trim() || requestId.length > 120)
    return {
      ok: false,
      error: {
        code: "INVALID_REQUEST_ID",
        message: "Request ID must contain 1–120 characters.",
      },
    };
  if (hasAppliedRequestId(state.appliedRequestIds, requestId))
    return {
      ok: false,
      error: {
        code: "DUPLICATE_REQUEST",
        message: "Request ID has already been applied.",
      },
    };
  return { ok: true };
}

function isPositiveSafeInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

function id(kind: string, sequence: number): string {
  return `${kind}-${sequence.toString().padStart(6, "0")}`;
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function fail<T = never>(
  state: GameState,
  code: DomainError["code"],
  message: string,
): Result<T> {
  void state;
  return { ok: false, error: { code, message } };
}
