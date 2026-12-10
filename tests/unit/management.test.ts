import { describe, expect, it } from "vitest";
import {
  advance,
  createInitialState,
  execute,
  validateState,
  type GameState,
} from "../../src/engine";

function apply(state: GameState, input: Record<string, unknown>): GameState {
  const result = execute(state, {
    ...input,
    requestId: `management-test:${state.revision}:${String(input.type)}`,
  } as Parameters<typeof execute>[1]);
  if (!result.ok)
    throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}

function prepared() {
  const created = createInitialState({
    seed: 1986,
    startingCashCents: 2_000_000,
  });
  if (!created.ok) throw new Error(created.error.message);
  let state = apply(created.value, {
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
  state = apply(state, {
    type: "recruitEmployee",
    definitionId: "employee.raymond-bishop",
  });
  const manager = state.workforceState.employees[0]!;
  state = apply(state, {
    type: "assignEmployee",
    employeeId: manager.employeeId,
    businessId,
  });
  return { state, businessId, managerId: manager.employeeId };
}

function configure(
  state: GameState,
  businessId: string,
  managerEmployeeId: string,
  overrides: Record<string, unknown> = {},
) {
  return apply(state, {
    type: "configureBusinessManagement",
    businessId,
    managerEmployeeId,
    enabled: true,
    autoReorder: true,
    autoRepair: true,
    autoReplaceWorker: true,
    autoPrice: true,
    reorderThresholdUnits: 20,
    reorderTargetUnits: 70,
    repairConditionThreshold: 60,
    minimumPriceCents: 500,
    maximumPriceCents: 800,
    dailyBudgetCents: 100_000,
    ...overrides,
  });
}

describe("M12 earned delegation and management by exception", () => {
  it("does not rehire a dismissed worker during automatic replacement", () => {
    const { state: preparedState, businessId, managerId } = prepared();
    let state = apply(preparedState, {
      type: "recruitEmployee",
      definitionId: "employee.maria-ortiz",
    });
    const maria = state.workforceState.employees.find(
      (entry) => entry.definitionId === "employee.maria-ortiz",
    )!;
    state = apply(state, {
      type: "assignEmployee",
      employeeId: maria.employeeId,
      businessId,
    });
    state = configure(state, businessId, managerId);
    state = apply(state, {
      type: "dismissEmployee",
      employeeId: maria.employeeId,
    });

    const reviewed = advance(state, 360);
    expect(reviewed.ok).toBe(true);
    if (!reviewed.ok) return;
    const mariaRecords = reviewed.value.workforceState.employees.filter(
      (entry) => entry.definitionId === "employee.maria-ortiz",
    );
    expect(mariaRecords).toHaveLength(1);
    expect(mariaRecords[0]).toMatchObject({
      employeeId: maria.employeeId,
      status: "dismissed",
      assignedBusinessId: null,
    });
    expect(
      reviewed.value.workforceState.employees.some(
        (entry) =>
          entry.definitionId === "employee.gerald-price" &&
          entry.status === "active" &&
          entry.assignedBusinessId === businessId,
      ),
    ).toBe(true);
  });

  it("pauses an old business policy and records an exception when its manager is reassigned", () => {
    const { state: preparedState, businessId, managerId } = prepared();
    const configured = configure(preparedState, businessId, managerId);
    const reassigned = apply(configured, {
      type: "assignEmployee",
      employeeId: managerId,
      businessId: null,
    });

    expect(reassigned.managementState.policies[0]).toMatchObject({
      businessId,
      managerEmployeeId: managerId,
      enabled: false,
    });
    expect(reassigned.managementState.exceptions).toContainEqual(
      expect.objectContaining({
        businessId,
        action: "manager_missing",
        status: "open",
      }),
    );
    expect(validateState(reassigned).ok).toBe(true);
  });

  it("runs a bounded reorder and replaces a vacant worker role on the virtual clock", () => {
    const { state: preparedState, businessId, managerId } = prepared();
    const state = configure(preparedState, businessId, managerId);
    const review = advance(state, 360, { offline: true });
    if (!review.ok) throw new Error(review.error.message);
    const business = review.value.businessState.businesses[0]!;
    expect(business.inboundUnits).toBe(70);
    expect(
      review.value.workforceState.operations.filter(
        (entry) => entry.status === "active",
      ),
    ).toHaveLength(1);
    expect(
      review.value.workforceState.employees.some(
        (entry) =>
          entry.definitionId === "employee.maria-ortiz" &&
          entry.assignedBusinessId === businessId,
      ),
    ).toBe(true);
    expect(review.value.managementState.budgetUsage).toEqual([
      expect.objectContaining({
        businessId,
        dayStartMinute: 0,
        spentCents: 17_700,
      }),
    ]);
    const operation = review.value.workforceState.operations[0]!;
    expect(
      review.value.accounts[`account.business.${businessId}.cash`]!
        .balanceCents,
    ).toBe(
      100_000 -
        operation.reservedCostCents -
        operation.deliveryFeeCents -
        business.operatingCostCents,
    );
    expect(validateState(review.value).ok).toBe(true);
  });

  it("reserves no spending above a daily cap and records one exception per day", () => {
    const { state: preparedState, businessId, managerId } = prepared();
    const state = configure(preparedState, businessId, managerId, {
      autoRepair: false,
      autoReplaceWorker: false,
      autoPrice: false,
      dailyBudgetCents: 100,
    });
    const reviewed = advance(state, 1_380, { offline: true });
    if (!reviewed.ok) throw new Error(reviewed.error.message);
    expect(reviewed.value.workforceState.operations).toHaveLength(0);
    expect(reviewed.value.managementState.budgetUsage).toHaveLength(0);
    expect(
      reviewed.value.managementState.exceptions.filter(
        (entry) => entry.action === "reorder" && entry.status === "open",
      ),
    ).toHaveLength(1);
    expect(
      reviewed.value.journal.some(
        (entry) => entry.cause === "supply_run_order",
      ),
    ).toBe(false);
    expect(validateState(reviewed.value).ok).toBe(true);
  });

  it("repairs business equipment, keeps prices inside policy bounds, and supports manager replacement and owner override", () => {
    const { state: preparedState, businessId, managerId } = prepared();
    let state = configure(preparedState, businessId, managerId, {
      autoReorder: false,
      autoReplaceWorker: false,
      minimumPriceCents: 700,
    });
    state = {
      ...state,
      businessState: {
        ...state.businessState,
        businesses: state.businessState.businesses.map((business) =>
          business.businessId === businessId
            ? { ...business, equipmentCondition: 60 }
            : business,
        ),
      },
    };
    const repaired = advance(state, 360);
    if (!repaired.ok) throw new Error(repaired.error.message);
    expect(repaired.value.businessState.businesses[0]).toMatchObject({
      equipmentCondition: 100,
      pricePerCustomerCents: 700,
      status: "active",
    });
    expect(repaired.value.journal.at(-1)?.cause).toBe("business_maintenance");
    expect(
      repaired.value.accounts["account.expense.business_maintenance"]
        ?.balanceCents,
    ).toBe(4_000);

    state = apply(repaired.value, {
      type: "dismissEmployee",
      employeeId: managerId,
    });
    expect(state.managementState.policies[0]?.enabled).toBe(false);
    expect(
      state.managementState.exceptions.some(
        (entry) =>
          entry.action === "manager_missing" && entry.status === "open",
      ),
    ).toBe(true);
    state = apply(state, {
      type: "recruitEmployee",
      definitionId: "employee.elaine-warner",
    });
    const replacement = state.workforceState.employees.find(
      (entry) => entry.definitionId === "employee.elaine-warner",
    )!;
    state = apply(state, {
      type: "assignEmployee",
      employeeId: replacement.employeeId,
      businessId,
    });
    state = configure(state, businessId, replacement.employeeId, {
      enabled: false,
    });
    expect(state.managementState.policies[0]).toMatchObject({
      managerEmployeeId: replacement.employeeId,
      enabled: false,
    });
    expect(
      state.managementState.exceptions.some(
        (entry) =>
          entry.action === "manager_missing" && entry.status === "open",
      ),
    ).toBe(false);
    expect(
      state.realEstate.properties.find(
        (entry) => entry.propertyId === "property.southside-market-stall",
      )?.ownerId,
    ).not.toBe(state.playerId);
    expect(validateState(state).ok).toBe(true);
  });
});
