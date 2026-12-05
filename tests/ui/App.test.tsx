import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../../src/ui/App";
import { useAppStore } from "../../src/store/appStore";

function makeLocks() {
  return {
    request: async <T,>(
      _name: string,
      _options: unknown,
      callback: (lock: object) => Promise<T>,
    ) => callback({}),
  };
}

describe("VICE-NET profiles and shell", () => {
  beforeEach(() => {
    localStorage.clear();
    useAppStore.setState({
      profiles: [],
      activeProfile: null,
      route: "dashboard",
      loading: false,
      readOnly: false,
      error: null,
      offlineSummary: null,
    });
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: makeLocks(),
    });
  });

  it("creates a local profile and opens implemented VICE-NET apps", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText("Profile name"), "Mia Chen");
    await user.selectOptions(screen.getByLabelText("Difficulty"), "ruthless");
    await user.click(
      screen.getByRole("button", { name: "Create local profile" }),
    );

    expect(
      await screen.findByRole("heading", { name: "Welcome back, Mia Chen" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Ruthless")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Current campaign goal" }),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "View campaign goals" }),
    );
    expect(
      screen.getByRole("heading", { name: "Campaign and long-term goals" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Classifieds/ }));
    expect(
      screen.getByRole("heading", { name: "Local work" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Start fallback job" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "City Map" }));
    expect(
      screen.getByRole("heading", { name: "San Palmera district map" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /San Palmera district layout/ }),
    ).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Map layer"), "demand");
    expect(
      screen.getByText("Demand index relative to baseline 100%"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Properties" }));
    expect(
      screen.getByRole("heading", { name: "Property exchange" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Southside Market Stall" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Businesses" }));
    expect(
      screen.getByRole("heading", { name: "Business exchange" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Buy or lease an accessible/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Management" }));
    expect(
      screen.getByRole("heading", { name: "Management by exception" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "No businesses to manage" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Campaign" }));
    expect(
      screen.getByRole("heading", { name: "Campaign and long-term goals" }),
    ).toBeInTheDocument();
    expect(screen.getByText("0 of 9 chapters complete")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Capabilities at hand" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Eddie's Garage")).toBeInTheDocument();
    expect(screen.getByText("First Paycheck")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Rankings" }));
    expect(
      screen.getByRole("heading", { name: "San Palmera rankings" }),
    ).toBeInTheDocument();
    expect(screen.getByText("You · Independent")).toBeInTheDocument();
    expect(screen.getByText("Moretti Family")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Messages" }));
    expect(
      screen.getByRole("heading", { name: "Decision inbox" }),
    ).toBeInTheDocument();
    expect(screen.getByText("No decisions waiting")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Intelligence" }));
    expect(
      screen.getByRole("heading", { name: "Pressure and attention" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Legal" }));
    expect(
      screen.getByRole("heading", { name: "Legal desk" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Organization" }));
    expect(
      screen.getByRole("heading", { name: "Organizations and affiliations" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Join a major faction" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Public activity estimate:/).length).toBe(4);
    expect(screen.queryByText("$15,000.00")).not.toBeInTheDocument();
    await user.click(
      screen.getAllByRole("button", { name: "Join faction" })[0]!,
    );
    expect(
      await screen.findByRole("heading", { name: "Moretti Family" }),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Leave organization" }),
    );
    expect(
      await screen.findByRole("heading", { name: "Join a major faction" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();
  });

  it("takes a bounded bank loan and opens the financial report", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText("Profile name"), "Finance Reader");
    await user.click(
      screen.getByRole("button", { name: "Create local profile" }),
    );
    await screen.findByRole("heading", {
      name: "Welcome back, Finance Reader",
    });
    await user.click(screen.getByRole("button", { name: "Banking" }));
    await user.clear(screen.getByLabelText("Borrow amount (USD)"));
    await user.type(screen.getByLabelText("Borrow amount (USD)"), "1000");
    await user.click(screen.getByRole("button", { name: "Borrow $1,000.00" }));
    expect(
      await screen.findAllByText("$1,000.00", { exact: true }),
    ).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Financials" }));
    expect(
      screen.getByRole("heading", { name: "Financial reports" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Debt and net worth")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Archives" }));
    expect(
      screen.getByRole("heading", { name: "Historical ledger archive" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Monthly summaries appear after your first game month."),
    ).toBeInTheDocument();
  });

  it("previews a save before importing it into a fresh profile", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText("Profile name"), "Original");
    await user.click(
      screen.getByRole("button", { name: "Create local profile" }),
    );
    await screen.findByRole("heading", { name: "Welcome back, Original" });
    const exported = Object.entries(localStorage).find(([key]) =>
      key.startsWith("neon-syndicate:slot:"),
    )?.[1];
    expect(exported).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Switch profile" }));
    const file = new File([exported!], "save.json", {
      type: "application/json",
    });
    Object.defineProperty(file, "text", { value: async () => exported! });
    fireEvent.change(screen.getByLabelText("Choose a save file"), {
      target: { files: [file] },
    });
    expect(await screen.findByText("Preview:")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Confirm import" }));
    expect(
      await screen.findByRole("heading", { name: "Welcome back, Original" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(useAppStore.getState().profiles).toHaveLength(2),
    );
  });

  it("shows an error for malformed import data and keeps the profile selector available", async () => {
    render(<App />);
    const invalidFile = new File(["not json"], "bad.json", {
      type: "application/json",
    });
    Object.defineProperty(invalidFile, "text", {
      value: async () => "not json",
    });
    fireEvent.change(screen.getByLabelText("Choose a save file"), {
      target: { files: [invalidFile] },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Save is not valid JSON",
    );
    expect(
      screen.getByRole("heading", { name: "Choose your profile" }),
    ).toBeInTheDocument();
  });

  it("opens Personnel and hires a candidate through a committed command", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText("Profile name"), "Crew Owner");
    await user.click(
      screen.getByRole("button", { name: "Create local profile" }),
    );
    await screen.findByRole("heading", { name: "Welcome back, Crew Owner" });
    await user.click(screen.getByRole("button", { name: "Personnel" }));
    expect(
      await screen.findByRole("heading", { name: "Crew and payroll" }),
    ).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Hire" })[0]!);
    expect(await screen.findByText(/Maria Ortiz/)).toBeInTheDocument();
  });
});
