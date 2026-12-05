import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createInitialState } from "../../src/engine";
import type { SaveEnvelope } from "../../src/persistence/save";
import { ManagementApp } from "../../src/ui/ManagementApp";

describe("M12 management dashboard", () => {
  it("presents a 20-business portfolio as a responsive division directory", () => {
    const initial = createInitialState({ seed: 12, startingCashCents: 1_000 });
    if (!initial.ok) throw new Error(initial.error.message);
    const business = {
      businessId: "business-view-1",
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
});
