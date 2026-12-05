import { BUSINESS_DEFINITIONS } from "../content/business";
import {
  BUSINESS_CONDITION_DAILY_DECAY,
  BUSINESS_REPAIR_COST_PER_POINT_CENTS,
  MANAGEMENT_EXCEPTION_HISTORY_LIMIT,
  MANAGEMENT_REVIEW_INTERVAL_MINUTES,
  validateManagementContent,
} from "../content/management";
import {
  BUSINESS_STORAGE_CAPACITY_UNITS,
  EMPLOYEE_DEFINITIONS,
  EXTERNAL_DELIVERY_FEE_CENTS,
} from "../content/workforce";
import { recordLedgerTransaction } from "./ledger";
import {
  appendAppliedRequestIds,
  hasAppliedRequestId,
} from "./workingCollections";
import { currentSupplyUnitPriceCents } from "./marketPricing";
import { executeWorkforceCommand } from "./workforce";
import type {
  BusinessInstance,
  BusinessManagementPolicy,
  GameState,
  ManagementBudgetUsage,
  ManagementException,
  ManagementReviewTask,
  ManagementState,
  Result,
} from "./types";

const MANAGER_ROLES = new Set([
  "supervisor",
  "business_manager",
  "division_manager",
]);

export function initializeManagement(state: GameState): Result<GameState> {
  const accounts = { ...state.accounts };
  accounts["account.expense.business_maintenance"] ??= {
    id: "account.expense.business_maintenance",
    currency: "USD",
    balanceCents: 0,
  };
  const prepared = { ...state, accounts };
  const managementState: ManagementState = {
    policies: [],
    exceptions: [],
    budgetUsage: [],
    nextReviewMinute: state.clockMinute + MANAGEMENT_REVIEW_INTERVAL_MINUTES,
  };
  const task: ManagementReviewTask = {
    id: taskId(state.nextId),
    dueMinute: managementState.nextReviewMinute,
    phase: 4,
    kind: "management_review",
  };
  return {
    ok: true,
    value: {
      ...prepared,
      stateVersion: 10,
      nextId: state.nextId + 1,
      managementState,
      scheduledTasks: [...state.scheduledTasks, task],
    },
  };
}

export function executeManagementCommand(
  state: GameState,
  command:
    | import("./types").ConfigureBusinessManagementCommand
    | import("./types").ResolveManagementExceptionCommand,
): Result<GameState> {
  if (
    !command.requestId.trim() ||
    command.requestId.length > 120 ||
    hasAppliedRequestId(state.appliedRequestIds, command.requestId)
  )
    return failure(
      "INVALID_REQUEST_ID",
      "Request ID is invalid or already used.",
    );
  if (validateManagementContent().length)
    return failure("INVALID_OPERATION", "Management tuning is invalid.");
  if (command.type === "resolveManagementException") {
    const target = state.managementState.exceptions.find(
      (exception) => exception.exceptionId === command.exceptionId,
    );
    if (!target || target.status !== "open")
      return failure(
        "INVALID_OPERATION",
        "Open management exception was not found.",
      );
    return {
      ok: true,
      value: {
        ...state,
        revision: state.revision + 1,
        appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
          command.requestId,
        ]),
        managementState: {
          ...state.managementState,
          exceptions: state.managementState.exceptions.map((exception) =>
            exception.exceptionId === target.exceptionId
              ? { ...exception, status: "resolved" }
              : exception,
          ),
        },
      },
    };
  }

  const business = state.businessState.businesses.find(
    (entry) =>
      entry.businessId === command.businessId && entry.status === "active",
  );
  const employee = state.workforceState.employees.find(
    (entry) =>
      entry.employeeId === command.managerEmployeeId &&
      entry.status === "active" &&
      entry.assignedBusinessId === command.businessId &&
      MANAGER_ROLES.has(entry.role),
  );
  const definition =
    business &&
    BUSINESS_DEFINITIONS.find((entry) => entry.id === business.definitionId);
  const storageCapacity =
    business && BUSINESS_STORAGE_CAPACITY_UNITS[business.definitionId];
  if (!business || !definition || !storageCapacity || !employee)
    return failure(
      "INVALID_EMPLOYEE",
      "Automation requires an active business and an assigned manager or supervisor.",
    );
  if (
    typeof command.enabled !== "boolean" ||
    typeof command.autoReorder !== "boolean" ||
    typeof command.autoRepair !== "boolean" ||
    typeof command.autoReplaceWorker !== "boolean" ||
    typeof command.autoPrice !== "boolean" ||
    !Number.isSafeInteger(command.reorderThresholdUnits) ||
    command.reorderThresholdUnits < 0 ||
    !Number.isSafeInteger(command.reorderTargetUnits) ||
    command.reorderTargetUnits <= command.reorderThresholdUnits ||
    command.reorderTargetUnits > storageCapacity ||
    !Number.isSafeInteger(command.repairConditionThreshold) ||
    command.repairConditionThreshold < 0 ||
    command.repairConditionThreshold > 99 ||
    !Number.isSafeInteger(command.minimumPriceCents) ||
    command.minimumPriceCents < 1 ||
    !Number.isSafeInteger(command.maximumPriceCents) ||
    command.maximumPriceCents < command.minimumPriceCents ||
    !Number.isSafeInteger(command.dailyBudgetCents) ||
    command.dailyBudgetCents < 0
  )
    return failure("INVALID_AMOUNT", "Manager policy contains invalid limits.");
  const policy: BusinessManagementPolicy = {
    businessId: business.businessId,
    managerEmployeeId: employee.employeeId,
    division: definition.category,
    enabled: command.enabled,
    autoReorder: command.autoReorder,
    autoRepair: command.autoRepair,
    autoReplaceWorker: command.autoReplaceWorker,
    autoPrice: command.autoPrice,
    reorderThresholdUnits: command.reorderThresholdUnits,
    reorderTargetUnits: command.reorderTargetUnits,
    repairConditionThreshold: command.repairConditionThreshold,
    minimumPriceCents: command.minimumPriceCents,
    maximumPriceCents: command.maximumPriceCents,
    dailyBudgetCents: command.dailyBudgetCents,
  };
  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
        command.requestId,
      ]),
      managementState: {
        ...state.managementState,
        policies: [
          ...state.managementState.policies.filter(
            (entry) => entry.businessId !== business.businessId,
          ),
          policy,
        ].sort((a, b) => compareIds(a.businessId, b.businessId)),
        exceptions: state.managementState.exceptions.map((exception) =>
          exception.businessId === business.businessId &&
          exception.action === "manager_missing" &&
          exception.status === "open"
            ? { ...exception, status: "resolved" }
            : exception,
        ),
      },
    },
  };
}

export function settleManagementReviewTask(
  initialState: GameState,
  task: ManagementReviewTask,
): Result<GameState> {
  if (
    task.dueMinute !== initialState.managementState.nextReviewMinute ||
    task.dueMinute < initialState.clockMinute
  )
    return failure("INVALID_TASK", "Management review task is stale.");

  let state = initialState;
  if (
    Math.floor(task.dueMinute / 1_440) >
    Math.floor((task.dueMinute - MANAGEMENT_REVIEW_INTERVAL_MINUTES) / 1_440)
  ) {
    const managedBusinessIds = new Set(
      state.managementState.policies
        .filter((policy) => policy.enabled)
        .map((policy) => policy.businessId),
    );
    const businesses = state.businessState.businesses.map((business) =>
      business.status === "active" &&
      business.isOpen &&
      managedBusinessIds.has(business.businessId)
        ? {
            ...business,
            equipmentCondition: Math.max(
              0,
              business.equipmentCondition - BUSINESS_CONDITION_DAILY_DECAY,
            ),
          }
        : business,
    );
    state = { ...state, businessState: { ...state.businessState, businesses } };
  }

  for (const policy of state.managementState.policies) {
    if (!policy.enabled) continue;
    let business = state.businessState.businesses.find(
      (entry) =>
        entry.businessId === policy.businessId && entry.status === "active",
    );
    if (!business) continue;
    const manager = state.workforceState.employees.find(
      (entry) =>
        entry.employeeId === policy.managerEmployeeId &&
        entry.status === "active" &&
        entry.assignedBusinessId === business!.businessId &&
        MANAGER_ROLES.has(entry.role),
    );
    if (!manager) {
      state = addException(
        state,
        business,
        "manager_missing",
        "Assigned manager is no longer available.",
        task.dueMinute,
      );
      state = {
        ...state,
        managementState: {
          ...state.managementState,
          policies: state.managementState.policies.map((entry) =>
            entry.businessId === policy.businessId
              ? { ...entry, enabled: false }
              : entry,
          ),
        },
      };
      continue;
    }

    if (policy.autoReplaceWorker) {
      const workerAssigned = state.workforceState.employees.some(
        (entry) =>
          entry.role === "worker" &&
          entry.status === "active" &&
          entry.assignedBusinessId === business!.businessId,
      );
      if (!workerAssigned) {
        const replacement = state.workforceState.employees.find(
          (entry) =>
            entry.role === "worker" &&
            entry.status === "active" &&
            entry.assignedBusinessId === null,
        );
        const nextCandidate = EMPLOYEE_DEFINITIONS.find(
          (entry) =>
            entry.role === "worker" &&
            !state.workforceState.employees.some(
              (employee) =>
                employee.definitionId === entry.id &&
                employee.status === "active",
            ),
        );
        const worker = replacement;
        if (worker) {
          const assigned = executeWorkforceCommand(state, {
            type: "assignEmployee",
            requestId: `management:replace:${business.businessId}:${task.dueMinute}`,
            employeeId: worker.employeeId,
            businessId: business.businessId,
          });
          if (assigned.ok) state = assigned.value;
          else
            state = addException(
              state,
              business,
              "replacement",
              assigned.error.message,
              task.dueMinute,
            );
        } else if (nextCandidate) {
          const cash =
            state.accounts[businessCashAccountId(business.businessId)];
          const definition = EMPLOYEE_DEFINITIONS.find(
            (entry) => entry.id === nextCandidate.id,
          )!;
          const spend = definition.dailyWageCents;
          if (
            (cash?.balanceCents ?? 0) < spend ||
            !canCommit(state, policy, task.dueMinute, spend)
          ) {
            state = addException(
              state,
              business,
              "replacement",
              "Budget or business cash is insufficient to replace the worker.",
              task.dueMinute,
            );
          } else {
            const hired = executeWorkforceCommand(state, {
              type: "recruitEmployee",
              requestId: `management:hire:${business.businessId}:${task.dueMinute}`,
              definitionId: nextCandidate.id,
            });
            if (!hired.ok)
              state = addException(
                state,
                business,
                "replacement",
                hired.error.message,
                task.dueMinute,
              );
            else {
              const employeeId =
                hired.value.workforceState.employees.at(-1)!.employeeId;
              const assigned = executeWorkforceCommand(hired.value, {
                type: "assignEmployee",
                requestId: `management:assign:${business.businessId}:${task.dueMinute}`,
                employeeId,
                businessId: business.businessId,
              });
              if (assigned.ok) {
                state = recordBudgetSpend(
                  assigned.value,
                  policy,
                  task.dueMinute,
                  spend,
                );
              } else
                state = addException(
                  state,
                  business,
                  "replacement",
                  assigned.error.message,
                  task.dueMinute,
                );
            }
          }
        } else
          state = addException(
            state,
            business,
            "replacement",
            "No eligible worker candidate is available.",
            task.dueMinute,
          );
      }
    }

    business = state.businessState.businesses.find(
      (entry) => entry.businessId === policy.businessId,
    )!;
    if (
      policy.autoRepair &&
      business.equipmentCondition <= policy.repairConditionThreshold &&
      business.equipmentCondition < 100
    ) {
      const cost =
        (100 - business.equipmentCondition) *
        BUSINESS_REPAIR_COST_PER_POINT_CENTS;
      const cash = state.accounts[businessCashAccountId(business.businessId)];
      if (
        !canCommit(state, policy, task.dueMinute, cost) ||
        !cash ||
        cash.balanceCents < cost
      ) {
        state = addException(
          state,
          business,
          "repair",
          "Budget or business cash is insufficient for equipment repair.",
          task.dueMinute,
        );
      } else {
        const repairedBusinessId = business.businessId;
        const repaired = recordLedgerTransaction(state, {
          requestId: `management:repair:${business.businessId}:${task.dueMinute}`,
          minute: task.dueMinute,
          cause: "business_maintenance",
          postings: [
            { accountId: cash.id, deltaCents: -cost },
            {
              accountId: "account.expense.business_maintenance",
              deltaCents: cost,
            },
          ],
        });
        if (!repaired.ok) return repaired;
        state = {
          ...recordBudgetSpend(repaired.value, policy, task.dueMinute, cost),
          businessState: {
            ...repaired.value.businessState,
            businesses: repaired.value.businessState.businesses.map((entry) =>
              entry.businessId === repairedBusinessId
                ? { ...entry, equipmentCondition: 100 }
                : entry,
            ),
          },
        };
      }
    }

    business = state.businessState.businesses.find(
      (entry) => entry.businessId === policy.businessId,
    )!;
    if (policy.autoPrice) {
      const price = Math.max(
        policy.minimumPriceCents,
        Math.min(policy.maximumPriceCents, business.pricePerCustomerCents),
      );
      if (price !== business.pricePerCustomerCents)
        state = {
          ...state,
          businessState: {
            ...state.businessState,
            businesses: state.businessState.businesses.map((entry) =>
              entry.businessId === business!.businessId
                ? { ...entry, pricePerCustomerCents: price }
                : entry,
            ),
          },
        };
    }

    business = state.businessState.businesses.find(
      (entry) => entry.businessId === policy.businessId,
    )!;
    if (
      policy.autoReorder &&
      business.stockUnits + business.inboundUnits <=
        policy.reorderThresholdUnits
    ) {
      const pending = state.workforceState.operations.some(
        (operation) =>
          operation.businessId === business!.businessId &&
          operation.status === "active",
      );
      if (!pending) {
        const capacity =
          BUSINESS_STORAGE_CAPACITY_UNITS[business.definitionId] ?? 0;
        const units = Math.min(
          policy.reorderTargetUnits -
            business.stockUnits -
            business.inboundUnits,
          capacity - business.stockUnits - business.inboundUnits,
          state.workforceState.supplierStock[
            BUSINESS_DEFINITIONS.find(
              (entry) => entry.id === business!.definitionId,
            )!.resourceId
          ] ?? 0,
        );
        const definition = BUSINESS_DEFINITIONS.find(
          (entry) => entry.id === business!.definitionId,
        )!;
        const cost =
          units > 0
            ? units * currentSupplyUnitPriceCents(state, definition) +
              EXTERNAL_DELIVERY_FEE_CENTS
            : 0;
        const cash = state.accounts[businessCashAccountId(business.businessId)];
        if (units <= 0) {
          state = addException(
            state,
            business,
            "reorder",
            "No supplier stock or storage capacity is available.",
            task.dueMinute,
          );
        } else if (
          !canCommit(state, policy, task.dueMinute, cost) ||
          !cash ||
          cash.balanceCents < cost
        ) {
          state = addException(
            state,
            business,
            "reorder",
            "Budget or business cash is insufficient for the order.",
            task.dueMinute,
          );
        } else {
          const ordered = executeWorkforceCommand(state, {
            type: "startSupplyRun",
            requestId: `management:reorder:${business.businessId}:${task.dueMinute}`,
            businessId: business.businessId,
            units,
            method: "external",
          });
          if (ordered.ok)
            state = recordBudgetSpend(
              ordered.value,
              policy,
              task.dueMinute,
              cost,
            );
          else
            state = addException(
              state,
              business,
              "reorder",
              ordered.error.message,
              task.dueMinute,
            );
        }
      }
    }
  }

  const nextReviewMinute = task.dueMinute + MANAGEMENT_REVIEW_INTERVAL_MINUTES;
  if (!Number.isSafeInteger(nextReviewMinute))
    return failure(
      "OVERFLOW",
      "Management review schedule exceeds safe game minutes.",
    );
  const nextTask: ManagementReviewTask = {
    id: taskId(state.nextId),
    dueMinute: nextReviewMinute,
    phase: task.phase,
    kind: "management_review",
  };
  const budgetUsage = state.managementState.budgetUsage.filter(
    (usage) => usage.dayStartMinute >= Math.max(0, task.dueMinute - 14 * 1_440),
  );
  return {
    ok: true,
    value: {
      ...state,
      revision: initialState.revision,
      nextId: state.nextId + 1,
      managementState: {
        ...state.managementState,
        budgetUsage,
        nextReviewMinute,
      },
      scheduledTasks: [
        ...state.scheduledTasks.filter((entry) => entry.id !== task.id),
        nextTask,
      ],
    },
  };
}

export function validateManagementState(state: GameState): boolean {
  const management = state.managementState;
  if (
    !management ||
    !Number.isSafeInteger(management.nextReviewMinute) ||
    management.nextReviewMinute <= state.clockMinute ||
    new Set(management.policies.map((entry) => entry.businessId)).size !==
      management.policies.length ||
    new Set(management.exceptions.map((entry) => entry.exceptionId)).size !==
      management.exceptions.length ||
    management.policies.some((policy) => {
      const business = state.businessState.businesses.find(
        (entry) => entry.businessId === policy.businessId,
      );
      const definition =
        business &&
        BUSINESS_DEFINITIONS.find(
          (entry) => entry.id === business.definitionId,
        );
      const manager = state.workforceState.employees.find(
        (entry) => entry.employeeId === policy.managerEmployeeId,
      );
      return (
        !business ||
        business.status !== "active" ||
        !definition ||
        policy.division !== definition.category ||
        !manager ||
        !MANAGER_ROLES.has(manager.role) ||
        (policy.enabled &&
          (manager.status !== "active" ||
            manager.assignedBusinessId !== business.businessId)) ||
        ![
          policy.enabled,
          policy.autoReorder,
          policy.autoRepair,
          policy.autoReplaceWorker,
          policy.autoPrice,
        ].every((value) => typeof value === "boolean") ||
        !Number.isSafeInteger(policy.reorderThresholdUnits) ||
        policy.reorderThresholdUnits < 0 ||
        !Number.isSafeInteger(policy.reorderTargetUnits) ||
        policy.reorderTargetUnits <= policy.reorderThresholdUnits ||
        policy.reorderTargetUnits >
          (BUSINESS_STORAGE_CAPACITY_UNITS[business.definitionId] ?? 0) ||
        !Number.isSafeInteger(policy.repairConditionThreshold) ||
        policy.repairConditionThreshold < 0 ||
        policy.repairConditionThreshold > 99 ||
        !Number.isSafeInteger(policy.minimumPriceCents) ||
        policy.minimumPriceCents < 1 ||
        !Number.isSafeInteger(policy.maximumPriceCents) ||
        policy.maximumPriceCents < policy.minimumPriceCents ||
        !Number.isSafeInteger(policy.dailyBudgetCents) ||
        policy.dailyBudgetCents < 0
      );
    }) ||
    management.exceptions.some((exception) => {
      const business = state.businessState.businesses.find(
        (entry) => entry.businessId === exception.businessId,
      );
      return (
        !business ||
        !exception.exceptionId ||
        !exception.reason.trim() ||
        !Number.isSafeInteger(exception.createdMinute) ||
        exception.createdMinute < 0 ||
        exception.createdMinute > state.clockMinute ||
        !["manager_missing", "reorder", "repair", "replacement"].includes(
          exception.action,
        ) ||
        !["open", "resolved"].includes(exception.status)
      );
    }) ||
    management.budgetUsage.some(
      (usage) =>
        !Number.isSafeInteger(usage.dayStartMinute) ||
        usage.dayStartMinute < 0 ||
        usage.dayStartMinute % 1_440 !== 0 ||
        !Number.isSafeInteger(usage.spentCents) ||
        usage.spentCents < 0 ||
        !state.businessState.businesses.some(
          (entry) => entry.businessId === usage.businessId,
        ),
    ) ||
    state.scheduledTasks.filter((entry) => entry.kind === "management_review")
      .length !== 1 ||
    state.scheduledTasks.find((entry) => entry.kind === "management_review")
      ?.dueMinute !== management.nextReviewMinute
  )
    return false;
  return true;
}

function canCommit(
  state: GameState,
  policy: BusinessManagementPolicy,
  minute: number,
  amount: number,
): boolean {
  const used =
    state.managementState.budgetUsage.find(
      (entry) =>
        entry.businessId === policy.businessId &&
        entry.dayStartMinute === Math.floor(minute / 1_440) * 1_440,
    )?.spentCents ?? 0;
  return (
    Number.isSafeInteger(amount) &&
    amount >= 0 &&
    used + amount <= policy.dailyBudgetCents
  );
}

function recordBudgetSpend(
  state: GameState,
  policy: BusinessManagementPolicy,
  minute: number,
  amount: number,
): GameState {
  const dayStartMinute = Math.floor(minute / 1_440) * 1_440;
  const existing = state.managementState.budgetUsage.find(
    (entry) =>
      entry.businessId === policy.businessId &&
      entry.dayStartMinute === dayStartMinute,
  );
  const budgetUsage: ManagementBudgetUsage[] = existing
    ? state.managementState.budgetUsage.map((entry) =>
        entry === existing
          ? { ...entry, spentCents: entry.spentCents + amount }
          : entry,
      )
    : [
        ...state.managementState.budgetUsage,
        { businessId: policy.businessId, dayStartMinute, spentCents: amount },
      ];
  return {
    ...state,
    managementState: { ...state.managementState, budgetUsage },
  };
}

function addException(
  state: GameState,
  business: BusinessInstance,
  action: ManagementException["action"],
  reason: string,
  minute: number,
): GameState {
  const day = Math.floor(minute / 1_440) * 1_440;
  const exceptionId = `${business.businessId}:${action}:${day}`;
  if (
    state.managementState.exceptions.some(
      (entry) => entry.exceptionId === exceptionId,
    )
  )
    return state;
  const exception: ManagementException = {
    exceptionId,
    businessId: business.businessId,
    action,
    reason,
    createdMinute: minute,
    status: "open",
  };
  return {
    ...state,
    managementState: {
      ...state.managementState,
      exceptions: [...state.managementState.exceptions, exception].slice(
        -MANAGEMENT_EXCEPTION_HISTORY_LIMIT,
      ),
    },
  };
}

function businessCashAccountId(businessId: string): string {
  return `account.business.${businessId}.cash`;
}
function taskId(number: number): string {
  return `task-${number.toString().padStart(6, "0")}`;
}
function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
function failure<T = never>(
  code:
    | "INVALID_REQUEST_ID"
    | "INVALID_OPERATION"
    | "INVALID_EMPLOYEE"
    | "INVALID_AMOUNT"
    | "INVALID_TASK"
    | "OVERFLOW",
  message: string,
): Result<T> {
  return { ok: false, error: { code, message } };
}
