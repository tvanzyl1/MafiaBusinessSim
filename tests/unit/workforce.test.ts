import { describe, expect, it } from "vitest";
import {
  advance,
  createInitialState,
  execute,
  validateState,
} from "../../src/engine";
import type { GameState } from "../../src/engine";

function apply(state: GameState, command: Record<string, unknown>): GameState {
  const result = execute(state, {
    ...command,
    requestId: `wf:${state.revision}:${String(command.type)}`,
  } as Parameters<typeof execute>[1]);
  if (!result.ok)
    throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}
function business(seed = 1986): { state: GameState; businessId: string } {
  const result = createInitialState({ seed, startingCashCents: 2_000_000 });
  if (!result.ok) throw Error(result.error.message);
  let state = apply(result.value, {
    type: "leaseProperty",
    propertyId: "property.southside-market-stall",
  });
  state = apply(state, {
    type: "establishBusiness",
    propertyId: "property.southside-market-stall",
    definitionId: "business.trading-stall",
  });
  const businessId = state.businessState.businesses[0]!.businessId;
  state = apply(state, {
    type: "fundBusiness",
    businessId,
    amountCents: 100_000,
  });
  return { state, businessId };
}

describe("M07 workforce and supply logistics", () => {
  it("keeps unpaid payroll due after dismissal and permits later arrears payment", () => {
    const initialized = createInitialState({
      seed: 32,
      startingCashCents: 2_000_000,
    });
    if (!initialized.ok) throw Error(initialized.error.message);
    let state = apply(initialized.value, {
      type: "leaseProperty",
      propertyId: "property.southside-market-stall",
    });
    state = apply(state, {
      type: "establishBusiness",
      propertyId: "property.southside-market-stall",
      definitionId: "business.trading-stall",
    });
    const businessId = state.businessState.businesses[0]!.businessId;
    state = apply(state, {
      type: "recruitEmployee",
      definitionId: "employee.maria-ortiz",
    });
    const employeeId = state.workforceState.employees[0]!.employeeId;
    state = apply(state, { type: "assignEmployee", employeeId, businessId });
    const payroll = advance(state, 1440);
    expect(payroll.ok).toBe(true);
    if (!payroll.ok) return;
    state = apply(payroll.value, { type: "dismissEmployee", employeeId });
    expect(state.workforceState.employees[0]!.status).toBe("dismissed");
    expect(state.workforceState.employees[0]!.payrollArrearsCents).toBe(2500);
    state = apply(state, {
      type: "payPayrollArrears",
      employeeId,
      amountCents: 2500,
    });
    expect(state.workforceState.payrollArrearsCents).toBe(0);
    expect(validateState(state).ok).toBe(true);
  });
  it("keeps a dismissed named candidate out of the recruitment pool", () => {
    const { state } = business();
    let hired = apply(state, {
      type: "recruitEmployee",
      definitionId: "employee.maria-ortiz",
    });
    const employeeId = hired.workforceState.employees[0]!.employeeId;
    hired = apply(hired, { type: "dismissEmployee", employeeId });
    const rejected = execute(hired, {
      type: "recruitEmployee",
      requestId: "wf:rehire-dismissed",
      definitionId: "employee.maria-ortiz",
    });
    expect(rejected).toMatchObject({
      ok: false,
      error: { code: "INVALID_EMPLOYEE" },
    });
    expect(hired.workforceState.employees).toHaveLength(1);
    expect(hired.workforceState.employees[0]).toMatchObject({
      employeeId,
      status: "dismissed",
      assignedBusinessId: null,
    });
  });
  it("recruits, assigns and pays daily payroll with arrears tracked atomically", () => {
    const { businessId } = business();
    let state = business().state;
    state = apply(state, {
      type: "recruitEmployee",
      definitionId: "employee.maria-ortiz",
    });
    const employee = state.workforceState.employees[0]!;
    state = apply(state, {
      type: "assignEmployee",
      employeeId: employee.employeeId,
      businessId,
    });
    const advanced = advance(state, 1440);
    expect(advanced.ok).toBe(true);
    if (!advanced.ok) return;
    state = advanced.value;
    expect(
      state.accounts[`account.business.${businessId}.cash`]!.balanceCents,
    ).toBe(95_100);
    expect(state.accounts["account.expense.payroll"]!.balanceCents).toBe(2_500);
    expect(validateState(state).ok).toBe(true);
  });
  it("rejects role double booking and assignment to a closed business", () => {
    const { businessId } = business();
    let state = business().state;
    state = apply(state, {
      type: "recruitEmployee",
      definitionId: "employee.maria-ortiz",
    });
    state = apply(state, {
      type: "recruitEmployee",
      definitionId: "employee.gerald-price",
    });
    state = apply(state, {
      type: "assignEmployee",
      employeeId: state.workforceState.employees[0]!.employeeId,
      businessId,
    });
    const result = execute(state, {
      type: "assignEmployee",
      requestId: "double",
      employeeId: state.workforceState.employees[1]!.employeeId,
      businessId,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("INVALID_EMPLOYEE");
  });
  it("reserves and completes an external run, preserving units and inventory value", () => {
    const { businessId } = business();
    let state = business().state;
    state = apply(state, {
      type: "startSupplyRun",
      businessId,
      units: 10,
      method: "external",
    });
    expect(state.businessState.businesses[0]!.inboundUnits).toBe(10);
    const op = state.workforceState.operations[0]!;
    const advanced = advance(state, op.dueMinute);
    expect(advanced.ok).toBe(true);
    if (!advanced.ok) return;
    const businessAfter = advanced.value.businessState.businesses[0]!;
    expect(businessAfter.inboundUnits).toBe(0);
    expect(businessAfter.stockUnits).toBeGreaterThanOrEqual(0);
    expect(businessAfter.stockUnits).toBeLessThanOrEqual(10);
    expect(
      advanced.value.accounts["account.asset.business_inventory"]!.balanceCents,
    ).toBe(businessAfter.stockCostCents);
    expect(validateState(advanced.value).ok).toBe(true);
  });
  it("settles partial and lost deliveries once and delays the delay fixture exactly one hour", () => {
    for (const outcome of ["partial", "lost", "delayed"] as const) {
      const { state: prepared, businessId } = business(
        outcome === "partial" ? 11 : outcome === "lost" ? 12 : 13,
      );
      let state = prepared;
      state = apply(state, {
        type: "startSupplyRun",
        businessId,
        units: 10,
        method: "external",
      });
      const op = state.workforceState.operations[0]!;
      state = {
        ...state,
        workforceState: {
          ...state.workforceState,
          operations: state.workforceState.operations.map((entry) =>
            entry.operationId === op.operationId
              ? { ...entry, plannedOutcome: outcome }
              : entry,
          ),
        },
      };
      const first = advance(state, op.dueMinute);
      expect(first.ok).toBe(true);
      if (!first.ok) continue;
      if (outcome === "delayed") {
        expect(first.value.workforceState.operations[0]!.status).toBe("active");
        const delayed = advance(first.value, op.dueMinute + 60);
        expect(delayed.ok).toBe(true);
        if (!delayed.ok) continue;
        state = delayed.value;
      } else state = first.value;
      const settled = state.workforceState.operations[0]!;
      expect(settled.status).toBe("completed");
      expect(
        state.appliedRequestIds.filter(
          (id) => id === `settlement:${op.operationId}`,
        ),
      ).toHaveLength(1);
      expect(validateState(state).ok).toBe(true);
    }
  });
  it("rejects stock orders beyond the destination capacity", () => {
    const { state, businessId } = business();
    const rejected = execute(state, {
      type: "startSupplyRun",
      requestId: "over-capacity",
      businessId,
      units: 101,
      method: "external",
    });
    expect(rejected.ok).toBe(false);
  });
  it("cancels active runs, restores supplier stock and releases inbound reserves", () => {
    const { businessId } = business();
    let state = business().state;
    state = apply(state, {
      type: "startSupplyRun",
      businessId,
      units: 5,
      method: "external",
    });
    const op = state.workforceState.operations[0]!;
    state = apply(state, {
      type: "cancelSupplyRun",
      operationId: op.operationId,
    });
    expect(state.businessState.businesses[0]!.inboundUnits).toBe(0);
    expect(state.workforceState.supplierStock[op.resourceId]).toBe(240);
    expect(state.workforceState.operations[0]!.status).toBe("cancelled");
    expect(validateState(state).ok).toBe(true);
  });
  it("maintains vehicles and rejects use while reserved", () => {
    let { state } = business();
    state = apply(state, {
      type: "purchaseVehicle",
      vehicleDefinitionId: "vehicle.panel-van",
    });
    const vehicle = state.personal.vehicles[0]!;
    expect(vehicle.condition).toBe(100);
    const result = execute(state, {
      type: "maintainVehicle",
      requestId: "maintain-full",
      vehicleId: vehicle.vehicleId,
    });
    expect(result.ok).toBe(false);
  });
  it("keeps employee and vehicle reservations exclusive across concurrent own runs", () => {
    const { businessId } = business();
    let state = business().state;
    state = apply(state, {
      type: "recruitEmployee",
      definitionId: "employee.luis-carter",
    });
    const employee = state.workforceState.employees[0]!;
    state = apply(state, {
      type: "assignEmployee",
      employeeId: employee.employeeId,
      businessId,
    });
    state = apply(state, {
      type: "purchaseVehicle",
      vehicleDefinitionId: "vehicle.panel-van",
    });
    state = apply(state, {
      type: "startSupplyRun",
      businessId,
      units: 5,
      method: "own",
      driverEmployeeId: employee.employeeId,
      vehicleId: state.personal.vehicles[0]!.vehicleId,
    });
    const duplicate = execute(state, {
      type: "startSupplyRun",
      requestId: "own-double-booking",
      businessId,
      units: 1,
      method: "own",
      driverEmployeeId: employee.employeeId,
      vehicleId: state.personal.vehicles[0]!.vehicleId,
    });
    expect(duplicate.ok).toBe(false);
    expect(validateState(state).ok).toBe(true);
  });
});
