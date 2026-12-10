import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createInitialState, execute } from "../../src/engine";
import type { GameState } from "../../src/engine";
import type { SaveEnvelope } from "../../src/persistence/save";
import { Businesses } from "../../src/ui/BusinessApps";

function businessState(): GameState {
  const created = createInitialState({
    seed: 22_001,
    startingCashCents: 1_000_000,
    playerName: "Withdrawal Test",
  });
  if (!created.ok) throw new Error(created.error.message);
  const leased = execute(created.value, {
    type: "leaseProperty",
    propertyId: "property.southside-market-stall",
    requestId: "ui:withdrawal:lease",
  });
  if (!leased.ok) throw new Error(leased.error.message);
  const established = execute(leased.value, {
    type: "establishBusiness",
    propertyId: "property.southside-market-stall",
    definitionId: "business.trading-stall",
    requestId: "ui:withdrawal:establish",
  });
  if (!established.ok) throw new Error(established.error.message);
  const businessId = established.value.businessState.businesses[0]!.businessId;
  const funded = execute(established.value, {
    type: "fundBusiness",
    businessId,
    amountCents: 10_000,
    requestId: "ui:withdrawal:fund",
  });
  if (!funded.ok) throw new Error(funded.error.message);
  return funded.value;
}

describe("M22 business withdrawals", () => {
  it("transfers a typed amount to personal cash and disables unaffordable withdrawals", async () => {
    const user = userEvent.setup();
    const state = businessState();
    const onCommand = vi.fn();
    render(
      <Businesses
        envelope={{ gameState: state } as SaveEnvelope}
        loading={false}
        onCommand={onCommand}
      />,
    );

    const amount = screen.getByLabelText(/Withdraw to personal cash \(USD\)/);
    expect(amount).toHaveValue("25");
    const withdraw = screen.getByRole("button", { name: "Withdraw funds" });
    expect(withdraw).toBeEnabled();

    await user.clear(amount);
    await user.type(amount, "25.50");
    expect(withdraw).toBeEnabled();
    await user.click(withdraw);
    expect(onCommand).toHaveBeenCalledWith({
      type: "withdrawBusinessFunds",
      businessId: state.businessState.businesses[0]!.businessId,
      amountCents: 2_550,
    });

    await user.clear(amount);
    await user.type(amount, "101.00");
    expect(withdraw).toBeDisabled();
  });

  it("shows the trading name and sends a rename command", async () => {
    const user = userEvent.setup();
    const state = businessState();
    const onCommand = vi.fn();
    render(
      <Businesses
        envelope={{ gameState: state } as SaveEnvelope}
        loading={false}
        onCommand={onCommand}
      />,
    );

    expect(
      screen.getByRole("heading", {
        name: "Trading Stall · Southside Market Stall",
      }),
    ).toBeInTheDocument();
    const name = screen.getByLabelText("Trading name", {
      selector: "input#business-name-business-000001",
    });
    await user.clear(name);
    await user.type(name, "Neon Suds");
    await user.click(screen.getByRole("button", { name: "Save name" }));
    expect(onCommand).toHaveBeenCalledWith({
      type: "renameBusiness",
      businessId: "business-000001",
      name: "Neon Suds",
    });
  });
});
