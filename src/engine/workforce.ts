import { BUSINESS_DEFINITIONS } from "../content/business";
import {
  BUSINESS_STORAGE_CAPACITY_UNITS,
  DELIVERY_OUTCOME_WEIGHTS,
  EMPLOYEE_DEFINITIONS,
  EXTERNAL_DELIVERY_FEE_CENTS,
  EXTERNAL_DELIVERY_MINUTES,
  MINIMUM_DELIVERY_VEHICLE_CONDITION,
  OWN_DELIVERY_FEE_CENTS,
  OWN_DELIVERY_MINUTES,
  PARTIAL_DELIVERY_BPS,
  SUPPLIER_STOCK_UNITS,
  VEHICLE_CONDITION_LOSS_PER_RUN,
  VEHICLE_MAINTENANCE_CENTS_PER_CONDITION_POINT,
  initialSupplierStock,
  validateWorkforceContent,
} from "../content/workforce";
import { recordLedgerTransaction } from "./ledger";
import {
  appendAppliedRequestIds,
  hasAppliedRequestId,
} from "./workingCollections";
import { nextUint32 } from "./rng";
import {
  businessCashAccountId,
  businessInventoryAccountId,
} from "./businesses";
import {
  currentSupplyUnitPriceCents,
  supplierPriceIndexBps,
} from "./marketPricing";
import type {
  DomainError,
  EmployeeInstance,
  GameState,
  Result,
  ScheduledTask,
  SupplyRunCompletionTask,
  SupplyRunOperation,
  WorkforceCommand,
  WorkforceState,
} from "./types";

const PHASE = 1;
export function initializeWorkforceState(): WorkforceState {
  return {
    employees: [],
    operations: [],
    nextOperationNumber: 1,
    payrollArrearsCents: 0,
    supplierStock: initialSupplierStock(),
  };
}

export function executeWorkforceCommand(
  state: GameState,
  command: WorkforceCommand,
): Result<GameState> {
  if (!validRequest(state, command.requestId))
    return failure(
      "DUPLICATE_REQUEST",
      "Request ID is invalid or already used.",
    );
  if (validateWorkforceContent().length)
    return failure("INVALID_EMPLOYEE", "Workforce content is invalid.");
  switch (command.type) {
    case "recruitEmployee":
      return recruit(state, command);
    case "assignEmployee":
      return assign(state, command);
    case "dismissEmployee":
      return dismiss(state, command);
    case "payPayrollArrears":
      return payArrears(state, command);
    case "maintainVehicle":
      return maintainVehicle(state, command);
    case "startSupplyRun":
      return startRun(state, command);
    case "cancelSupplyRun":
      return cancelRun(state, command);
  }
}

export function settleEmployeePayrollTask(
  state: GameState,
  task: Extract<ScheduledTask, { kind: "employee_payroll" }>,
): Result<GameState> {
  const employee = state.workforceState.employees.find(
    (e) => e.employeeId === task.employeeId,
  );
  if (
    !employee ||
    employee.status !== "active" ||
    employee.assignedBusinessId === null ||
    employee.nextPayrollMinute !== task.dueMinute
  )
    return failure("INVALID_TASK", `Payroll task ${task.id} is invalid.`);
  const definition = EMPLOYEE_DEFINITIONS.find(
    (e) => e.id === employee.definitionId,
  );
  const business = state.businessState.businesses.find(
    (b) =>
      b.businessId === employee.assignedBusinessId && b.status === "active",
  );
  const businessCash =
    business && state.accounts[businessCashAccountId(business.businessId)];
  if (!definition || !business || !businessCash)
    return failure(
      "INVALID_TASK",
      `Payroll employer for ${employee.employeeId} is invalid.`,
    );
  const paid = Math.min(definition.dailyWageCents, businessCash.balanceCents);
  const unpaid = definition.dailyWageCents - paid;
  const tx = recordLedgerTransaction(state, {
    requestId: `payroll:${employee.employeeId}:${task.dueMinute}`,
    minute: task.dueMinute,
    cause: "employee_payroll",
    postings: [
      { accountId: businessCash.id, deltaCents: -paid },
      {
        accountId: "account.expense.payroll",
        deltaCents: definition.dailyWageCents,
      },
      ...(unpaid
        ? [{ accountId: "account.player.payroll_arrears", deltaCents: -unpaid }]
        : []),
    ],
  });
  if (!tx.ok) return tx;
  const nextPayrollMinute = task.dueMinute + 1440;
  if (!Number.isSafeInteger(nextPayrollMinute))
    return failure("OVERFLOW", "Payroll schedule exceeds safe game minutes.");
  const nextId = tx.value.nextId;
  return {
    ok: true,
    value: {
      ...tx.value,
      nextId: nextId + 1,
      workforceState: {
        ...tx.value.workforceState,
        payrollArrearsCents:
          tx.value.workforceState.payrollArrearsCents + unpaid,
        employees: tx.value.workforceState.employees.map((e) =>
          e.employeeId === employee.employeeId
            ? {
                ...e,
                payrollArrearsCents: e.payrollArrearsCents + unpaid,
                nextPayrollMinute,
              }
            : e,
        ),
      },
      scheduledTasks: [
        ...tx.value.scheduledTasks,
        {
          id: taskId(nextId),
          dueMinute: nextPayrollMinute,
          phase: PHASE,
          kind: "employee_payroll",
          employeeId: employee.employeeId,
        },
      ],
    },
  };
}

export function settleSupplyRunTask(
  state: GameState,
  task: SupplyRunCompletionTask,
): Result<GameState> {
  const operation = state.workforceState.operations.find(
    (entry) => entry.operationId === task.operationId,
  );
  if (
    !operation ||
    operation.status !== "active" ||
    operation.dueMinute !== task.dueMinute ||
    operation.settlementId !== null
  )
    return failure(
      "INVALID_TASK",
      `Supply task ${task.id} is invalid or already settled.`,
    );
  if (operation.plannedOutcome === "delayed" && operation.delayCount === 0) {
    const dueMinute = task.dueMinute + 60;
    const destination = state.businessState.businesses.find(
      (b) => b.businessId === operation.businessId,
    );
    const lease =
      destination &&
      state.realEstate.leases.find(
        (entry) =>
          entry.propertyId === destination.propertyId &&
          entry.status === "active" &&
          entry.tenantId === state.playerId,
      );
    if (lease && dueMinute > lease.endsAtMinute) {
      // Keep the promised arrival before lease expiry instead of stranding reserved stock.
    } else {
      const nextId = state.nextId;
      const delayed: SupplyRunOperation = {
        ...operation,
        dueMinute,
        delayCount: 1,
      };
      return {
        ok: true,
        value: {
          ...state,
          revision: state.revision + 1,
          nextId: nextId + 1,
          workforceState: {
            ...state.workforceState,
            operations: state.workforceState.operations.map((o) =>
              o.operationId === operation.operationId ? delayed : o,
            ),
          },
          scheduledTasks: [
            ...state.scheduledTasks.filter((t) => t.id !== task.id),
            {
              id: taskId(nextId),
              dueMinute,
              phase: PHASE,
              kind: "supply_run_completion",
              operationId: operation.operationId,
            },
          ],
        },
      };
    }
  }
  const settlementId = `settlement:${operation.operationId}`;
  if (hasAppliedRequestId(state.appliedRequestIds, settlementId))
    return failure(
      "DUPLICATE_REQUEST",
      "Supply run settlement has already been applied.",
    );
  const business = state.businessState.businesses.find(
    (b) => b.businessId === operation.businessId,
  );
  if (!business || business.status !== "active")
    return failure(
      "INVALID_OPERATION",
      "Supply destination is no longer active.",
    );
  const delivered =
    operation.plannedOutcome === "lost"
      ? 0
      : operation.plannedOutcome === "partial"
        ? Math.max(
            1,
            Math.ceil((operation.units * PARTIAL_DELIVERY_BPS) / 10_000),
          )
        : operation.units;
  const receivedCost = delivered * operation.unitCostCents;
  const lostCost = operation.reservedCostCents - receivedCost;
  let draft = state;
  if (lostCost > 0) {
    const loss = recordLedgerTransaction(draft, {
      requestId: `${settlementId}:loss`,
      minute: task.dueMinute,
      cause: "supply_run_loss",
      postings: [
        {
          accountId: businessInventoryAccountId(
            state.businessState.businesses.find(
              (business) => business.businessId === operation.businessId,
            )?.ownerId ?? state.playerId,
            state.playerId,
          ),
          deltaCents: -lostCost,
        },
        { accountId: "account.expense.supply_loss", deltaCents: lostCost },
      ],
      appliedRequestIds: [settlementId],
    });
    if (!loss.ok) return loss;
    draft = loss.value;
  } else
    draft = {
      ...draft,
      appliedRequestIds: appendAppliedRequestIds(draft.appliedRequestIds, [
        settlementId,
      ]),
    };
  const employees = draft.workforceState.employees.map((e) =>
    e.employeeId === operation.driverEmployeeId
      ? { ...e, assignedOperationId: null }
      : e,
  );
  const vehicles = draft.personal.vehicles.map((v) =>
    v.vehicleId === operation.vehicleId
      ? {
          ...v,
          assignedOperationId: null,
          condition: Math.max(0, v.condition - VEHICLE_CONDITION_LOSS_PER_RUN),
        }
      : v,
  );
  const operationDone = {
    ...operation,
    status: "completed" as const,
    settlementId,
  };
  const businesses = draft.businessState.businesses.map((b) =>
    b.businessId === business.businessId
      ? {
          ...b,
          stockUnits: b.stockUnits + delivered,
          stockCostCents: b.stockCostCents + receivedCost,
          inboundUnits: b.inboundUnits - operation.units,
          inboundCostCents: b.inboundCostCents - operation.reservedCostCents,
        }
      : b,
  );
  return {
    ok: true,
    value: {
      ...draft,
      revision: state.revision + 1,
      workforceState: {
        ...draft.workforceState,
        employees,
        operations: draft.workforceState.operations.map((o) =>
          o.operationId === operation.operationId ? operationDone : o,
        ),
      },
      personal: { ...draft.personal, vehicles },
      businessState: { ...draft.businessState, businesses },
      scheduledTasks: draft.scheduledTasks.filter((t) => t.id !== task.id),
    },
  };
}

function recruit(
  state: GameState,
  c: Extract<WorkforceCommand, { type: "recruitEmployee" }>,
): Result<GameState> {
  const definition = EMPLOYEE_DEFINITIONS.find((e) => e.id === c.definitionId);
  if (
    !definition ||
    state.workforceState.employees.some(
      (e) => e.definitionId === c.definitionId && e.status === "active",
    )
  )
    return failure(
      "INVALID_EMPLOYEE",
      "Candidate is unavailable or already hired.",
    );
  const employeeId = `employee-${state.nextId.toString().padStart(6, "0")}`;
  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      nextId: state.nextId + 1,
      appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
        c.requestId,
      ]),
      workforceState: {
        ...state.workforceState,
        employees: [
          ...state.workforceState.employees,
          {
            employeeId,
            definitionId: definition.id,
            role: definition.role,
            status: "active",
            hiredMinute: state.clockMinute,
            assignedBusinessId: null,
            assignedOperationId: null,
            nextPayrollMinute: null,
            payrollArrearsCents: 0,
          },
        ],
      },
    },
  };
}
function assign(
  state: GameState,
  c: Extract<WorkforceCommand, { type: "assignEmployee" }>,
): Result<GameState> {
  const employee = state.workforceState.employees.find(
    (e) => e.employeeId === c.employeeId && e.status === "active",
  );
  if (!employee || employee.assignedOperationId)
    return failure("INVALID_EMPLOYEE", "Active employee is unavailable.");
  const business =
    c.businessId === null
      ? undefined
      : state.businessState.businesses.find(
          (b) => b.businessId === c.businessId && b.status === "active",
        );
  if (c.businessId !== null && !business)
    return failure("INVALID_BUSINESS", "Active business was not found.");
  const others = state.workforceState.employees.filter(
    (e) =>
      e.employeeId !== employee.employeeId &&
      e.assignedBusinessId === c.businessId &&
      e.status === "active",
  );
  if (c.businessId !== null && others.some((e) => e.role === employee.role))
    return failure(
      "INVALID_EMPLOYEE",
      "This business already has an employee in that role.",
    );
  if (employee.assignedBusinessId === c.businessId)
    return failure("INVALID_EMPLOYEE", "Employee already has this assignment.");
  const old = employee.assignedBusinessId;
  const arrears = employee.payrollArrearsCents;
  let draft = state;
  let nextId = state.nextId;
  let tasks = state.scheduledTasks.filter(
    (t) =>
      !(t.kind === "employee_payroll" && t.employeeId === employee.employeeId),
  );
  let due: number | null = null;
  if (c.businessId !== null) {
    due = (Math.floor(state.clockMinute / 1440) + 1) * 1440;
    if (!Number.isSafeInteger(due))
      return failure("OVERFLOW", "Payroll schedule exceeds safe game minutes.");
    tasks = [
      ...tasks,
      {
        id: taskId(nextId++),
        dueMinute: due,
        phase: PHASE,
        kind: "employee_payroll",
        employeeId: employee.employeeId,
      },
    ];
  }
  const businesses = state.businessState.businesses.map((b) =>
    b.businessId === old || b.businessId === c.businessId
      ? {
          ...b,
          assignedEmployeeIds: b.assignedEmployeeIds
            .filter((id) => id !== employee.employeeId)
            .concat(b.businessId === c.businessId ? [employee.employeeId] : []),
        }
      : b,
  );
  const affectedPolicies = state.managementState.policies.filter(
    (policy) => policy.managerEmployeeId === employee.employeeId,
  );
  const managerExceptions = affectedPolicies
    .filter((policy) => policy.enabled)
    .map((policy) => ({
      exceptionId: `${policy.businessId}:manager_missing:${Math.floor(state.clockMinute / 1_440) * 1_440}`,
      businessId: policy.businessId,
      action: "manager_missing" as const,
      reason:
        "The assigned manager was reassigned. Automation was paused for owner review.",
      createdMinute: state.clockMinute,
      status: "open" as const,
    }));
  draft = {
    ...draft,
    revision: state.revision + 1,
    nextId,
    appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
      c.requestId,
    ]),
    scheduledTasks: tasks,
    businessState: { ...state.businessState, businesses },
    workforceState: {
      ...state.workforceState,
      employees: state.workforceState.employees.map((e) =>
        e.employeeId === employee.employeeId
          ? { ...e, assignedBusinessId: c.businessId, nextPayrollMinute: due }
          : e,
      ),
    },
    managementState: {
      ...state.managementState,
      policies: state.managementState.policies.map((policy) =>
        policy.managerEmployeeId === employee.employeeId
          ? { ...policy, enabled: false }
          : policy,
      ),
      exceptions: [
        ...state.managementState.exceptions,
        ...managerExceptions.filter(
          (exception) =>
            !state.managementState.exceptions.some(
              (entry) => entry.exceptionId === exception.exceptionId,
            ),
        ),
      ],
    },
  };
  void arrears;
  return { ok: true, value: draft };
}
function dismiss(
  state: GameState,
  c: Extract<WorkforceCommand, { type: "dismissEmployee" }>,
): Result<GameState> {
  const e = state.workforceState.employees.find(
    (x) => x.employeeId === c.employeeId && x.status === "active",
  );
  if (!e || e.assignedOperationId)
    return failure(
      "INVALID_EMPLOYEE",
      "Employee is unavailable for dismissal.",
    );
  const businesses = state.businessState.businesses.map((b) => ({
    ...b,
    assignedEmployeeIds: b.assignedEmployeeIds.filter(
      (id) => id !== e.employeeId,
    ),
  }));
  const affectedPolicies = state.managementState.policies.filter(
    (policy) => policy.managerEmployeeId === e.employeeId && policy.enabled,
  );
  const managerExceptions = affectedPolicies.map((policy) => ({
    exceptionId: `${policy.businessId}:manager_missing:${Math.floor(state.clockMinute / 1_440) * 1_440}`,
    businessId: policy.businessId,
    action: "manager_missing" as const,
    reason:
      "The assigned manager left employment. Automation was paused for owner review.",
    createdMinute: state.clockMinute,
    status: "open" as const,
  }));
  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
        c.requestId,
      ]),
      scheduledTasks: state.scheduledTasks.filter(
        (t) =>
          !(t.kind === "employee_payroll" && t.employeeId === e.employeeId),
      ),
      businessState: { ...state.businessState, businesses },
      workforceState: {
        ...state.workforceState,
        employees: state.workforceState.employees.map((x) =>
          x.employeeId === e.employeeId
            ? {
                ...x,
                status: "dismissed",
                assignedBusinessId: null,
                nextPayrollMinute: null,
              }
            : x,
        ),
      },
      managementState: {
        ...state.managementState,
        policies: state.managementState.policies.map((policy) =>
          policy.managerEmployeeId === e.employeeId
            ? { ...policy, enabled: false }
            : policy,
        ),
        exceptions: [
          ...state.managementState.exceptions,
          ...managerExceptions.filter(
            (exception) =>
              !state.managementState.exceptions.some(
                (entry) => entry.exceptionId === exception.exceptionId,
              ),
          ),
        ],
      },
    },
  };
}
function payArrears(
  state: GameState,
  c: Extract<WorkforceCommand, { type: "payPayrollArrears" }>,
): Result<GameState> {
  const e = state.workforceState.employees.find(
    (x) => x.employeeId === c.employeeId,
  );
  if (
    !e ||
    !Number.isSafeInteger(c.amountCents) ||
    c.amountCents <= 0 ||
    c.amountCents > e.payrollArrearsCents
  )
    return failure(
      "INVALID_AMOUNT",
      "Payroll arrears payment must be within the employee balance.",
    );
  const cash = state.accounts["account.player.cash"];
  if (!cash || cash.balanceCents < c.amountCents)
    return failure("INSUFFICIENT_FUNDS", "Personal cash is insufficient.");
  const tx = recordLedgerTransaction(state, {
    requestId: c.requestId,
    minute: state.clockMinute,
    cause: "payroll_arrears_payment",
    postings: [
      { accountId: cash.id, deltaCents: -c.amountCents },
      {
        accountId: "account.player.payroll_arrears",
        deltaCents: c.amountCents,
      },
    ],
  });
  if (!tx.ok) return tx;
  return {
    ok: true,
    value: {
      ...tx.value,
      workforceState: {
        ...tx.value.workforceState,
        payrollArrearsCents:
          tx.value.workforceState.payrollArrearsCents - c.amountCents,
        employees: tx.value.workforceState.employees.map((x) =>
          x.employeeId === e.employeeId
            ? {
                ...x,
                payrollArrearsCents: x.payrollArrearsCents - c.amountCents,
              }
            : x,
        ),
      },
    },
  };
}
function maintainVehicle(
  state: GameState,
  c: Extract<WorkforceCommand, { type: "maintainVehicle" }>,
): Result<GameState> {
  const v = state.personal.vehicles.find((x) => x.vehicleId === c.vehicleId);
  if (!v || v.assignedOperationId)
    return failure(
      "INVALID_VEHICLE",
      "Vehicle is unavailable for maintenance.",
    );
  const cost =
    (100 - v.condition) * VEHICLE_MAINTENANCE_CENTS_PER_CONDITION_POINT;
  const cash = state.accounts["account.player.cash"];
  if (!cash || cash.balanceCents < cost)
    return failure(
      "INSUFFICIENT_FUNDS",
      "Personal cash is insufficient for maintenance.",
    );
  if (cost === 0)
    return failure("INVALID_VEHICLE", "Vehicle is already in full condition.");
  const tx = recordLedgerTransaction(state, {
    requestId: c.requestId,
    minute: state.clockMinute,
    cause: "vehicle_maintenance",
    postings: [
      { accountId: cash.id, deltaCents: -cost },
      { accountId: "account.expense.vehicle_maintenance", deltaCents: cost },
    ],
  });
  if (!tx.ok) return tx;
  return {
    ok: true,
    value: {
      ...tx.value,
      personal: {
        ...tx.value.personal,
        vehicles: tx.value.personal.vehicles.map((x) =>
          x.vehicleId === v.vehicleId ? { ...x, condition: 100 } : x,
        ),
      },
    },
  };
}
function startRun(
  state: GameState,
  c: Extract<WorkforceCommand, { type: "startSupplyRun" }>,
): Result<GameState> {
  const b = state.businessState.businesses.find(
    (x) => x.businessId === c.businessId && x.status === "active",
  );
  if (!b) return failure("INVALID_BUSINESS", "Active business was not found.");
  if (state.eventSystem.suspendedTargetIds.includes(b.businessId))
    return failure(
      "INVALID_OPERATION",
      "Resolve the pending critical event before operating this business.",
    );
  const def = BUSINESS_DEFINITIONS.find((x) => x.id === b.definitionId);
  if (!def || !Number.isSafeInteger(c.units) || c.units < 1 || c.units > 240)
    return failure("INVALID_INVENTORY", "Supply quantity is invalid.");
  const unitCostCents = currentSupplyUnitPriceCents(state, def);
  const reservedCost = c.units * unitCostCents;
  const fee =
    c.method === "own" ? OWN_DELIVERY_FEE_CENTS : EXTERNAL_DELIVERY_FEE_CENTS;
  const supplier = state.workforceState.supplierStock[def.resourceId] ?? 0;
  const capacity = BUSINESS_STORAGE_CAPACITY_UNITS[b.definitionId] ?? 0;
  const cash = state.accounts[businessCashAccountId(b.businessId)];
  if (supplier < c.units || b.stockUnits + b.inboundUnits + c.units > capacity)
    return failure(
      "INVALID_INVENTORY",
      "Supplier stock or business storage capacity is insufficient.",
    );
  if (!cash || cash.balanceCents < reservedCost + fee)
    return failure(
      "INSUFFICIENT_FUNDS",
      "Business cash is insufficient for supplies and delivery.",
    );
  let driver: EmployeeInstance | undefined;
  let vehicle = undefined as
    GameState["personal"]["vehicles"][number] | undefined;
  if (c.method === "own") {
    driver = state.workforceState.employees.find(
      (e) =>
        e.employeeId === c.driverEmployeeId &&
        e.role === "driver" &&
        e.status === "active" &&
        e.assignedBusinessId === b.businessId &&
        e.assignedOperationId === null,
    );
    vehicle = state.personal.vehicles.find(
      (v) =>
        v.vehicleId === c.vehicleId &&
        v.assignedOperationId === null &&
        v.condition >= MINIMUM_DELIVERY_VEHICLE_CONDITION,
    );
    if (!driver || !vehicle || vehicle.cargoCapacityUnits < c.units)
      return failure(
        "INVALID_OPERATION",
        "Own delivery requires an assigned driver and an available suitable vehicle.",
      );
  } else if (c.method !== "external")
    return failure("INVALID_OPERATION", "Delivery method is invalid.");
  const due =
    state.clockMinute +
    (c.method === "own" ? OWN_DELIVERY_MINUTES : EXTERNAL_DELIVERY_MINUTES);
  if (!Number.isSafeInteger(due))
    return failure("OVERFLOW", "Delivery time exceeds safe game minutes.");
  const lease = state.realEstate.leases.find(
    (l) => l.propertyId === b.propertyId && l.status === "active",
  );
  if (lease && lease.tenantId === state.playerId && due > lease.endsAtMinute)
    return failure(
      "INVALID_OPERATION",
      "Delivery would arrive after this business lease expires.",
    );
  const roll = nextUint32(state.rng);
  const value = roll.value % 10_000;
  let plannedOutcome: SupplyRunOperation["plannedOutcome"] = "delivered";
  let cursor = 0;
  for (const [kind, weight] of Object.entries(DELIVERY_OUTCOME_WEIGHTS)) {
    cursor += weight;
    if (value < cursor) {
      plannedOutcome = kind as SupplyRunOperation["plannedOutcome"];
      break;
    }
  }
  const supplierStock = {
    ...state.workforceState.supplierStock,
    [def.resourceId]: supplier - c.units,
  };
  const tx = recordLedgerTransaction(state, {
    requestId: c.requestId,
    minute: state.clockMinute,
    cause: "supply_run_order",
    postings: [
      { accountId: cash.id, deltaCents: -(reservedCost + fee) },
      {
        accountId: businessInventoryAccountId(b.ownerId, state.playerId),
        deltaCents: reservedCost,
      },
      { accountId: "account.expense.external_delivery", deltaCents: fee },
    ],
  });
  if (!tx.ok) return tx;
  const operationId = `supply-${state.workforceState.nextOperationNumber.toString().padStart(6, "0")}`;
  const op: SupplyRunOperation = {
    operationId,
    businessId: b.businessId,
    resourceId: def.resourceId,
    units: c.units,
    unitCostCents,
    reservedCostCents: reservedCost,
    deliveryFeeCents: fee,
    method: c.method,
    driverEmployeeId: driver?.employeeId ?? null,
    vehicleId: vehicle?.vehicleId ?? null,
    startedMinute: state.clockMinute,
    dueMinute: due,
    plannedOutcome,
    delayCount: 0,
    status: "active",
    settlementId: null,
  };
  const taskIdValue = tx.value.nextId;
  return {
    ok: true,
    value: {
      ...tx.value,
      nextId: taskIdValue + 1,
      rng: roll.rng,
      workforceState: {
        ...tx.value.workforceState,
        nextOperationNumber: state.workforceState.nextOperationNumber + 1,
        supplierStock,
        operations: [...state.workforceState.operations, op],
        employees: tx.value.workforceState.employees.map((e) =>
          e.employeeId === driver?.employeeId
            ? { ...e, assignedOperationId: operationId }
            : e,
        ),
      },
      personal: {
        ...tx.value.personal,
        vehicles: tx.value.personal.vehicles.map((v) =>
          v.vehicleId === vehicle?.vehicleId
            ? { ...v, assignedOperationId: operationId }
            : v,
        ),
      },
      businessState: {
        ...tx.value.businessState,
        businesses: tx.value.businessState.businesses.map((x) =>
          x.businessId === b.businessId
            ? {
                ...x,
                inboundUnits: x.inboundUnits + c.units,
                inboundCostCents: x.inboundCostCents + reservedCost,
              }
            : x,
        ),
      },
      rivalEconomyState: {
        ...tx.value.rivalEconomyState,
        supplierPriceBps: {
          ...tx.value.rivalEconomyState.supplierPriceBps,
          [def.resourceId]: supplierPriceIndexBps(
            supplierStock[def.resourceId] ?? 0,
          ),
        },
      },
      scheduledTasks: [
        ...tx.value.scheduledTasks,
        {
          id: taskId(taskIdValue),
          dueMinute: due,
          phase: PHASE,
          kind: "supply_run_completion",
          operationId,
        },
      ],
    },
  };
}
function cancelRun(
  state: GameState,
  c: Extract<WorkforceCommand, { type: "cancelSupplyRun" }>,
): Result<GameState> {
  const o = state.workforceState.operations.find(
    (x) => x.operationId === c.operationId && x.status === "active",
  );
  if (!o)
    return failure("INVALID_OPERATION", "Active supply run was not found.");
  const b = state.businessState.businesses.find(
    (x) => x.businessId === o.businessId,
  );
  if (!b) return failure("INVALID_BUSINESS", "Supply destination is missing.");
  const cashId = businessCashAccountId(b.businessId);
  const tx = recordLedgerTransaction(state, {
    requestId: c.requestId,
    minute: state.clockMinute,
    cause: "supply_run_cancel",
    postings: [
      {
        accountId: businessInventoryAccountId(b.ownerId, state.playerId),
        deltaCents: -o.reservedCostCents,
      },
      { accountId: cashId, deltaCents: o.reservedCostCents },
    ],
  });
  if (!tx.ok) return tx;
  const supplierStock = {
    ...tx.value.workforceState.supplierStock,
    [o.resourceId]:
      (tx.value.workforceState.supplierStock[o.resourceId] ?? 0) + o.units,
  };
  return {
    ok: true,
    value: {
      ...tx.value,
      workforceState: {
        ...tx.value.workforceState,
        supplierStock,
        operations: tx.value.workforceState.operations.map((x) =>
          x.operationId === o.operationId
            ? {
                ...x,
                status: "cancelled",
                settlementId: `cancel:${x.operationId}`,
              }
            : x,
        ),
        employees: tx.value.workforceState.employees.map((e) =>
          e.employeeId === o.driverEmployeeId
            ? { ...e, assignedOperationId: null }
            : e,
        ),
      },
      personal: {
        ...tx.value.personal,
        vehicles: tx.value.personal.vehicles.map((v) =>
          v.vehicleId === o.vehicleId ? { ...v, assignedOperationId: null } : v,
        ),
      },
      businessState: {
        ...tx.value.businessState,
        businesses: tx.value.businessState.businesses.map((x) =>
          x.businessId === b.businessId
            ? {
                ...x,
                inboundUnits: x.inboundUnits - o.units,
                inboundCostCents: x.inboundCostCents - o.reservedCostCents,
              }
            : x,
        ),
      },
      rivalEconomyState: {
        ...tx.value.rivalEconomyState,
        supplierPriceBps: {
          ...tx.value.rivalEconomyState.supplierPriceBps,
          [o.resourceId]: supplierPriceIndexBps(
            supplierStock[o.resourceId] ?? 0,
          ),
        },
      },
      scheduledTasks: tx.value.scheduledTasks.filter(
        (t) =>
          !(
            t.kind === "supply_run_completion" &&
            t.operationId === o.operationId
          ),
      ),
    },
  };
}

export function validateWorkforceState(state: GameState): boolean {
  const w = state.workforceState;
  if (
    !w ||
    !Array.isArray(w.employees) ||
    !Array.isArray(w.operations) ||
    !Number.isSafeInteger(w.payrollArrearsCents) ||
    w.payrollArrearsCents < 0 ||
    !Number.isSafeInteger(w.nextOperationNumber) ||
    w.nextOperationNumber < 1
  )
    return false;
  const ids = new Set<string>();
  let arrears = 0;
  for (const e of w.employees) {
    if (
      ids.has(e.employeeId) ||
      !EMPLOYEE_DEFINITIONS.some(
        (d) => d.id === e.definitionId && d.role === e.role,
      ) ||
      !(["active", "dismissed"] as string[]).includes(e.status) ||
      !Number.isSafeInteger(e.hiredMinute) ||
      e.hiredMinute < 0 ||
      e.hiredMinute > state.clockMinute ||
      !Number.isSafeInteger(e.payrollArrearsCents) ||
      e.payrollArrearsCents < 0
    )
      return false;
    ids.add(e.employeeId);
    arrears += e.payrollArrearsCents;
    if (
      e.assignedBusinessId &&
      !state.businessState.businesses.some(
        (b) =>
          b.businessId === e.assignedBusinessId &&
          b.status === "active" &&
          b.assignedEmployeeIds.includes(e.employeeId),
      )
    )
      return false;
    const payrollTasks = state.scheduledTasks.filter(
      (t) => t.kind === "employee_payroll" && t.employeeId === e.employeeId,
    );
    if (e.status === "active" && e.assignedBusinessId !== null) {
      if (
        !Number.isSafeInteger(e.nextPayrollMinute) ||
        e.nextPayrollMinute! <= state.clockMinute ||
        payrollTasks.length !== 1 ||
        payrollTasks[0]!.dueMinute !== e.nextPayrollMinute
      )
        return false;
    } else if (e.nextPayrollMinute !== null || payrollTasks.length !== 0)
      return false;
    if (
      e.assignedOperationId &&
      !w.operations.some(
        (o) =>
          o.operationId === e.assignedOperationId &&
          o.status === "active" &&
          o.driverEmployeeId === e.employeeId,
      )
    )
      return false;
  }
  if (
    arrears !== w.payrollArrearsCents ||
    !Number.isSafeInteger(arrears) ||
    state.accounts["account.player.payroll_arrears"]?.balanceCents !== -arrears
  )
    return false;
  const opIds = new Set<string>();
  const inboundByBusiness = new Map<string, { units: number; cost: number }>();
  for (const o of w.operations) {
    const definition = BUSINESS_DEFINITIONS.find(
      (entry) => entry.resourceId === o.resourceId,
    );
    if (
      opIds.has(o.operationId) ||
      !definition ||
      !Number.isSafeInteger(o.units) ||
      o.units < 1 ||
      o.units > 240 ||
      !Number.isSafeInteger(o.unitCostCents) ||
      o.unitCostCents < definition.supplyUnitCostCents ||
      o.unitCostCents > definition.supplyUnitCostCents * 2 ||
      !Number.isSafeInteger(o.reservedCostCents) ||
      o.reservedCostCents !== o.units * o.unitCostCents ||
      !Number.isSafeInteger(o.startedMinute) ||
      o.startedMinute < 0 ||
      o.startedMinute > state.clockMinute ||
      !Number.isSafeInteger(o.dueMinute) ||
      o.dueMinute <= o.startedMinute ||
      !["own", "external"].includes(o.method) ||
      !["delivered", "partial", "delayed", "lost"].includes(o.plannedOutcome) ||
      !["active", "completed", "cancelled"].includes(o.status) ||
      !Number.isSafeInteger(o.delayCount) ||
      o.delayCount < 0 ||
      o.delayCount > 1
    )
      return false;
    opIds.add(o.operationId);
    if (o.status === "active") {
      const b = state.businessState.businesses.find(
        (x) => x.businessId === o.businessId,
      );
      const completionTasks = state.scheduledTasks.filter(
        (t) =>
          t.kind === "supply_run_completion" &&
          t.operationId === o.operationId &&
          t.dueMinute === o.dueMinute,
      );
      if (
        !b ||
        BUSINESS_DEFINITIONS.find((entry) => entry.id === b.definitionId)
          ?.resourceId !== o.resourceId ||
        b.inboundUnits < o.units ||
        completionTasks.length !== 1
      )
        return false;
      const aggregate = inboundByBusiness.get(o.businessId) ?? {
        units: 0,
        cost: 0,
      };
      aggregate.units += o.units;
      aggregate.cost += o.reservedCostCents;
      if (
        !Number.isSafeInteger(aggregate.units) ||
        !Number.isSafeInteger(aggregate.cost)
      )
        return false;
      inboundByBusiness.set(o.businessId, aggregate);
      if (
        o.method === "own" &&
        (!o.driverEmployeeId ||
          !o.vehicleId ||
          !w.employees.some(
            (e) =>
              e.employeeId === o.driverEmployeeId &&
              e.assignedOperationId === o.operationId,
          ) ||
          !state.personal.vehicles.some(
            (v) =>
              v.vehicleId === o.vehicleId &&
              v.assignedOperationId === o.operationId,
          ))
      )
        return false;
      if (
        o.method === "external" &&
        (o.driverEmployeeId !== null || o.vehicleId !== null)
      )
        return false;
    }
    if (
      o.status === "completed" &&
      (!o.settlementId ||
        !hasAppliedRequestId(state.appliedRequestIds, o.settlementId))
    )
      return false;
    if (
      o.status !== "active" &&
      o.status !== "completed" &&
      o.status !== "cancelled"
    )
      return false;
  }
  if (
    state.businessState.businesses.some(
      (b) =>
        b.inboundUnits !== (inboundByBusiness.get(b.businessId)?.units ?? 0) ||
        b.inboundCostCents !== (inboundByBusiness.get(b.businessId)?.cost ?? 0),
    )
  )
    return false;
  const supplierIds = Object.keys(initialSupplierStock());
  return (
    Object.keys(w.supplierStock).length === supplierIds.length &&
    supplierIds.every(
      (id) =>
        Number.isSafeInteger(w.supplierStock[id]) &&
        w.supplierStock[id]! >= 0 &&
        w.supplierStock[id]! <= SUPPLIER_STOCK_UNITS,
    )
  );
}

function validRequest(s: GameState, id: string): boolean {
  return (
    !!id.trim() &&
    id.length <= 120 &&
    !hasAppliedRequestId(s.appliedRequestIds, id)
  );
}
function taskId(n: number): string {
  return `task-${n.toString().padStart(6, "0")}`;
}
function failure<T = never>(
  code: DomainError["code"],
  message: string,
): Result<T> {
  return { ok: false, error: { code, message } };
}
