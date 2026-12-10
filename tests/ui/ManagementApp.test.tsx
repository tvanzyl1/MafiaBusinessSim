import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createInitialState } from "../../src/engine";
import type { SaveEnvelope } from "../../src/persistence/save";
import { ManagementApp } from "../../src/ui/ManagementApp";

describe("M12 management dashboard", () => {
  it("presents a 20-business portfolio as a responsive division directory", () => {
    const initial = createInitialState({ seed: 12, startingCashCents: 1_000 });
    if (!initial.ok) throw new Error(initial.error.message);
    const business = {
      businessId: "business-view-1",
      name: "Trading Stall",
      definitionId: "business.trading-stall",
      propertyId: "property.southside-market-stall",
      ownerId: initial.value.playerId,
      status: "active" as const,
      establishedMinute: 0,
      isOpen: true,
      pricePerCustomerCents: 650,
      stockUnits: 0,
      stockCostCents: 0,
      staffingUnits: 1 as const,
      upgradeLevel: 0,
      equipmentCondition: 100,
      arrearsCents: 0,
      nextTradeMinute: 60,
      customersServed: 0,
      revenueCents: 0,
      costOfGoodsCents: 0,
      operatingCostCents: 0,
      assignedEmployeeIds: [],
      inboundUnits: 0,
      inboundCostCents: 0,
    };
    const envelope = {
      gameState: {
        ...initial.value,
        businessState: {
          ...initial.value.businessState,
          businesses: Array.from({ length: 20 }, (_, index) => ({
            ...business,
            businessId: `business-view-${index + 1}`,
          })),
        },
      },
    } as unknown as SaveEnvelope;

    render(<ManagementApp envelope={envelope} onCommand={() => undefined} />);
    expect(
      screen.getByText("ACTIVE BUSINESSES").nextElementSibling,
    ).toHaveTextContent("20");
    expect(
      screen.getAllByRole("heading", { name: "Trading Stall" }),
    ).toHaveLength(20);
    expect(
      screen.getByRole("heading", { name: "Retail division" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/Hire and assign a manager in Personnel first/),
    ).toHaveLength(20);
  });

  it("explains a paused policy with no assigned manager and prevents a stale resume", () => {
    const initial = createInitialState({ seed: 13, startingCashCents: 1_000 });
    if (!initial.ok) throw new Error(initial.error.message);
    const business = {
      businessId: "business-paused-policy",
      name: "Test Shop",
      definitionId: "business.trading-stall",
      propertyId: "property.southside-market-stall",
      ownerId: initial.value.playerId,
      status: "active" as const,
      establishedMinute: 0,
      isOpen: true,
      pricePerCustomerCents: 650,
      stockUnits: 0,
      stockCostCents: 0,
      staffingUnits: 1 as const,
      upgradeLevel: 0,
      equipmentCondition: 100,
      arrearsCents: 0,
      nextTradeMinute: 60,
      customersServed: 0,
      revenueCents: 0,
      costOfGoodsCents: 0,
      operatingCostCents: 0,
      assignedEmployeeIds: [],
      inboundUnits: 0,
      inboundCostCents: 0,
    };
    const envelope = {
      gameState: {
        ...initial.value,
        businessState: {
          ...initial.value.businessState,
          businesses: [business],
        },
        managementState: {
          ...initial.value.managementState,
          policies: [
            {
              businessId: business.businessId,
              managerEmployeeId: "employee-moved-away",
              division: "retail",
              enabled: false,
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
            },
          ],
        },
      },
    } as unknown as SaveEnvelope;

    render(<ManagementApp envelope={envelope} onCommand={() => undefined} />);

    expect(
      screen.getByText(
        "Assigned manager unavailable · policy paused for owner review",
      ),
    ).toHaveAttribute("role", "status");
    expect(
      screen.getByText(/Hire and assign a supervisor or manager in Personnel/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Resume manager policy" }),
    ).toBeDisabled();
  });

  it("lets the owner disable automatic worker replacement without pausing the policy", () => {
    const initial = createInitialState({ seed: 14, startingCashCents: 1_000 });
    if (!initial.ok) throw new Error(initial.error.message);
    const business = {
      businessId: "business-worker-policy",
      name: "Test Shop",
      definitionId: "business.trading-stall",
      propertyId: "property.southside-market-stall",
      ownerId: initial.value.playerId,
      status: "active" as const,
      establishedMinute: 0,
      isOpen: true,
      pricePerCustomerCents: 650,
      stockUnits: 0,
      stockCostCents: 0,
      staffingUnits: 1 as const,
      upgradeLevel: 0,
      equipmentCondition: 100,
      arrearsCents: 0,
      nextTradeMinute: 60,
      customersServed: 0,
      revenueCents: 0,
      costOfGoodsCents: 0,
      operatingCostCents: 0,
      assignedEmployeeIds: ["employee-supervisor"],
      inboundUnits: 0,
      inboundCostCents: 0,
    };
    const manager = {
      employeeId: "employee-supervisor",
      definitionId: "employee.elaine-warner",
      role: "supervisor" as const,
      status: "active" as const,
      hiredMinute: 0,
      assignedBusinessId: business.businessId,
      assignedOperationId: null,
      nextPayrollMinute: 1_440,
      payrollArrearsCents: 0,
    };
    const envelope = {
      gameState: {
        ...initial.value,
        businessState: {
          ...initial.value.businessState,
          businesses: [business],
        },
        workforceState: {
          ...initial.value.workforceState,
          employees: [manager],
        },
        managementState: {
          ...initial.value.managementState,
          policies: [
            {
              businessId: business.businessId,
              managerEmployeeId: manager.employeeId,
              division: "retail",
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
            },
          ],
        },
      },
    } as unknown as SaveEnvelope;
    const onCommand = vi.fn();

    render(<ManagementApp envelope={envelope} onCommand={onCommand} />);

    const replacementToggle = screen.getByRole("checkbox", {
      name: "Replace vacant worker automatically",
    });
    expect(replacementToggle).toBeChecked();
    fireEvent.click(replacementToggle);
    expect(onCommand).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "configureBusinessManagement",
        businessId: business.businessId,
        managerEmployeeId: manager.employeeId,
        enabled: true,
        autoReplaceWorker: false,
      }),
    );
  });
});
