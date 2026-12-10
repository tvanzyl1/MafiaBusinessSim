import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createInitialState, execute } from "../../src/engine";
import type { GameState } from "../../src/engine";
import type { SaveEnvelope } from "../../src/persistence/save";
import { Businesses } from "../../src/ui/BusinessApps";
import { Properties } from "../../src/ui/PropertyApps";

function initialState(
  difficulty: "casual" | "standard" | "ruthless" | "hardcore" = "standard",
): GameState {
  const created = createInitialState({
    seed: 1706,
    startingCashCents: 2_000_000,
    difficulty,
  });
  if (!created.ok) throw new Error(created.error.message);
  return created.value;
}

function envelope(gameState: GameState): SaveEnvelope {
  return { gameState } as SaveEnvelope;
}

function properties(state: GameState) {
  return render(
    <Properties
      envelope={envelope(state)}
      selectedDistrictId="district.southside"
      onSelectDistrict={() => undefined}
      loading={false}
      onCommand={() => undefined}
      onDevelop={() => undefined}
    />,
  );
}

function businesses(state: GameState) {
  return render(
    <Businesses
      envelope={envelope(state)}
      loading={false}
      onCommand={() => undefined}
    />,
  );
}

describe("M17 property and business availability explanations", () => {
  it("shows owned-home, rental, repair, and current-value choices on a purchased flat", () => {
    const created = createInitialState({
      seed: 21_021,
      startingCashCents: 2_000_000,
    });
    if (!created.ok) throw new Error(created.error.message);
    const purchased = execute(created.value, {
      type: "buyProperty",
      requestId: "ui:m21:buy-flat",
      propertyId: "property.southside-corner-flat",
    });
    if (!purchased.ok) throw new Error(purchased.error.message);
    const state: GameState = {
      ...purchased.value,
      realEstate: {
        ...purchased.value.realEstate,
        properties: purchased.value.realEstate.properties.map((property) =>
          property.propertyId === "property.southside-corner-flat"
            ? { ...property, condition: 85 }
            : property,
        ),
      },
    };
    const onCommand = vi.fn();
    render(
      <Properties
        envelope={envelope(state)}
        selectedDistrictId="district.southside"
        onSelectDistrict={() => undefined}
        loading={false}
        onCommand={onCommand}
        onDevelop={() => undefined}
      />,
    );

    const card = screen
      .getByRole("heading", { name: "Palm Court Flat" })
      .closest("article");
    expect(card).not.toBeNull();
    expect(
      within(card!).getByText("Estimated market value"),
    ).toBeInTheDocument();
    expect(within(card!).getByText("Book value")).toBeInTheDocument();
    expect(within(card!).getByText(/85%/)).toBeInTheDocument();
    expect(within(card!).getByText(/maintenance needed/)).toBeInTheDocument();
    expect(
      within(card!).getByRole("button", { name: "Make this my home" }),
    ).toBeEnabled();
    expect(
      within(card!).getByRole("button", { name: "Offer for rent" }),
    ).toBeEnabled();
    expect(
      within(card!).getByRole("button", { name: /Repair to full/ }),
    ).toBeEnabled();
  });

  it("shows a lease for vacant rival premises on Standard without offering a purchase", () => {
    const state = initialState();
    const faction = state.organizationState.organizations.find(
      (entry) => entry.kind === "faction",
    )!;
    const updated: GameState = {
      ...state,
      realEstate: {
        ...state.realEstate,
        properties: state.realEstate.properties.map((property) =>
          property.propertyId === "property.southside-market-stall"
            ? {
                ...property,
                ownerId: faction.organizationId,
                forSale: false,
                forLease: false,
                bookValueCents: 650_000,
              }
            : property,
        ),
      },
    };

    properties(updated);

    const card = screen
      .getByRole("heading", { name: "Southside Market Stall" })
      .closest("article");
    expect(card).not.toBeNull();
    const cardView = within(card!);
    expect(cardView.getByText(faction.name)).toBeInTheDocument();
    expect(
      cardView.getByText(
        "Rival faction property is not offered for player purchase.",
      ),
    ).toBeInTheDocument();
    expect(
      cardView.queryByRole("button", { name: /^Buy/ }),
    ).not.toBeInTheDocument();
    expect(cardView.getByRole("button", { name: /^Lease/ })).toBeEnabled();
  });

  it("disables rival leases on Ruthless with a difficulty explanation", () => {
    const state = initialState("ruthless");
    const faction = state.organizationState.organizations.find(
      (entry) => entry.kind === "faction",
    )!;
    const updated: GameState = {
      ...state,
      realEstate: {
        ...state.realEstate,
        properties: state.realEstate.properties.map((property) =>
          property.propertyId === "property.southside-market-stall"
            ? { ...property, ownerId: faction.organizationId, forLease: false }
            : property,
        ),
      },
    };

    properties(updated);

    const card = screen
      .getByRole("heading", { name: "Southside Market Stall" })
      .closest("article");
    expect(card).not.toBeNull();
    const cardView = within(card!);
    expect(cardView.getByRole("button", { name: /^Lease/ })).toBeDisabled();
    expect(
      cardView.getByText(
        "Leasing rival-faction property is available on Casual and Standard difficulty only.",
      ),
    ).toBeInTheDocument();
    expect(
      cardView.queryByRole("button", { name: /^Buy/ }),
    ).not.toBeInTheDocument();
  });

  it("explains that an occupied property cannot be leased", () => {
    const state = initialState();
    const updated: GameState = {
      ...state,
      realEstate: {
        ...state.realEstate,
        properties: state.realEstate.properties.map((property) =>
          property.propertyId === "property.southside-market-stall"
            ? { ...property, forLease: false }
            : property,
        ),
        leases: [
          ...state.realEstate.leases,
          {
            leaseId: "lease.ui-occupied-stall",
            propertyId: "property.southside-market-stall",
            landlordId: "owner.market",
            tenantId: "tenant.ui",
            tenantName: "Market Tailor",
            tenantProfileId: null,
            dailyRentCents: 3_200,
            startedMinute: 0,
            endsAtMinute: 14 * 1_440,
            nextRentMinute: 1_440,
            depositHeldCents: 0,
            arrearsCents: 0,
            status: "active",
          },
        ],
      },
    };

    properties(updated);

    const card = screen
      .getByRole("heading", { name: "Southside Market Stall" })
      .closest("article");
    expect(card).not.toBeNull();
    expect(
      within(card!).getByText(
        "Not available for lease while occupied by Market Tailor.",
      ),
    ).toBeInTheDocument();
  });

  it("identifies an active business as the reason a premises cannot be leased", () => {
    const state = initialState();
    const faction = state.organizationState.organizations.find(
      (entry) => entry.kind === "faction",
    )!;
    const updated: GameState = {
      ...state,
      realEstate: {
        ...state.realEstate,
        properties: state.realEstate.properties.map((property) =>
          property.propertyId === "property.southside-market-stall"
            ? {
                ...property,
                ownerId: faction.organizationId,
                forSale: false,
                forLease: false,
                bookValueCents: 650_000,
              }
            : property,
        ),
      },
      businessState: {
        ...state.businessState,
        businesses: [
          {
            businessId: "business.ui-rival-stall",
            name: "Market Corner",
            definitionId: "business.trading-stall",
            propertyId: "property.southside-market-stall",
            ownerId: faction.organizationId,
            status: "active",
            establishedMinute: 0,
            isOpen: true,
            pricePerCustomerCents: 650,
            stockUnits: 0,
            stockCostCents: 0,
            staffingUnits: 1,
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
          },
        ],
      },
    };

    properties(updated);

    const card = screen
      .getByRole("heading", { name: "Southside Market Stall" })
      .closest("article");
    expect(card).not.toBeNull();
    expect(
      within(card!).getByText("Occupied by Trading Stall"),
    ).toBeInTheDocument();
    expect(
      within(card!).getByText("An active business occupies this property."),
    ).toBeInTheDocument();
  });

  it("explains an undeveloped site needs construction before a business can fit", () => {
    const state = initialState();
    const updated: GameState = {
      ...state,
      realEstate: {
        ...state.realEstate,
        properties: state.realEstate.properties.map((property) =>
          property.propertyId === "property.southside-development-lot"
            ? {
                ...property,
                ownerId: state.playerId,
                bookValueCents: 220_000,
                forSale: false,
                forLease: false,
              }
            : property,
        ),
      },
    };

    businesses(updated);

    expect(screen.getByLabelText("Owned or leased property")).toHaveValue(
      "property.southside-development-lot",
    );
    expect(screen.queryByLabelText("Business type")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Develop this lot in Properties first",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "7-game-day construction",
    );
  });

  it("shows the completion day while a site is under construction", () => {
    const state = initialState();
    const updated: GameState = {
      ...state,
      realEstate: {
        ...state.realEstate,
        properties: state.realEstate.properties.map((property) =>
          property.propertyId === "property.southside-development-lot"
            ? {
                ...property,
                ownerId: state.playerId,
                bookValueCents: 220_000,
                forSale: false,
                forLease: false,
              }
            : property,
        ),
      },
      territoryState: {
        ...state.territoryState,
        developmentProjects: [
          {
            propertyId: "property.southside-development-lot",
            ownerId: state.playerId,
            startedMinute: 0,
            dueMinute: 8 * 1_440,
            costCents: 300_000,
            status: "building",
            settlementId: null,
          },
        ],
      },
    };

    businesses(updated);

    expect(screen.getByRole("status")).toHaveTextContent(
      "eligible after Day 9",
    );
  });

  it("uses the completed commercial type to offer compatible businesses", () => {
    const state = initialState();
    const updated: GameState = {
      ...state,
      realEstate: {
        ...state.realEstate,
        properties: state.realEstate.properties.map((property) =>
          property.propertyId === "property.southside-development-lot"
            ? {
                ...property,
                ownerId: state.playerId,
                bookValueCents: 220_000,
                developedTypeId: "property-type.commercial",
                forSale: false,
                forLease: false,
              }
            : property,
        ),
      },
      territoryState: {
        ...state.territoryState,
        developmentProjects: [
          {
            propertyId: "property.southside-development-lot",
            ownerId: state.playerId,
            startedMinute: 0,
            dueMinute: 7 * 1_440,
            costCents: 300_000,
            status: "completed",
            settlementId: "development-settlement-ui",
          },
        ],
      },
    };

    businesses(updated);

    const businessType = screen.getByLabelText("Business type");
    expect(businessType).toHaveTextContent("Laundromat");
    expect(businessType).toHaveTextContent("Pawn Shop");
    expect(businessType).toHaveTextContent("Garage");
    expect(businessType).toHaveTextContent("Neighborhood Bar");
  });

  it("explains when an owned property type has no configured businesses", () => {
    const state = initialState();
    const updated: GameState = {
      ...state,
      realEstate: {
        ...state.realEstate,
        properties: state.realEstate.properties.map((property) =>
          property.propertyId === "property.southside-corner-flat"
            ? {
                ...property,
                ownerId: state.playerId,
                bookValueCents: 525_000,
                forSale: false,
                forLease: false,
              }
            : property,
        ),
      },
    };

    businesses(updated);

    expect(screen.getByRole("status")).toHaveTextContent(
      "No business types are currently configured for residential properties.",
    );
  });
});
