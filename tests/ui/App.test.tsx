import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../../src/ui/App";
import { useAppStore } from "../../src/store/appStore";
import { EVENT_DEFINITIONS } from "../../src/content/events";
import { PROPERTY_DEFINITIONS } from "../../src/content/city";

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
    expect(
      screen.getByRole("heading", { name: "City desk" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Needs attention" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Cash outlook" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "First steps" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Contacts" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("All clear. Nothing needs a response right now."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Scheduled payments · next 24 game hours"),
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

  it("hides the starter checklist after all first steps are complete", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(
      screen.getByLabelText("Profile name"),
      "Established Player",
    );
    await user.click(
      screen.getByRole("button", { name: "Create local profile" }),
    );
    await screen.findByRole("heading", {
      name: "Welcome back, Established Player",
    });

    const profile = useAppStore.getState().activeProfile;
    if (!profile) throw new Error("New profile was not activated.");
    const eventDefinition = EVENT_DEFINITIONS[0]!;
    const developmentProperty = PROPERTY_DEFINITIONS.find(
      (property) =>
        property.propertyTypeId === "property-type.development-site",
    );
    if (!developmentProperty)
      throw new Error("Development-site fixture is missing.");
    act(() =>
      useAppStore.setState({
        activeProfile: {
          ...profile,
          gameState: {
            ...profile.gameState,
            realEstate: {
              ...profile.gameState.realEstate,
              properties: profile.gameState.realEstate.properties.map(
                (property) =>
                  property.propertyId === developmentProperty.id
                    ? { ...property, ownerId: profile.gameState.playerId }
                    : property,
              ),
            },
            territoryState: {
              ...profile.gameState.territoryState,
              developmentProjects: [
                {
                  propertyId: developmentProperty.id,
                  ownerId: profile.gameState.playerId,
                  startedMinute: 0,
                  dueMinute: 1_440,
                  costCents: 100_000,
                  status: "building",
                  settlementId: null,
                },
              ],
            },
            eventSystem: {
              ...profile.gameState.eventSystem,
              events: [
                {
                  eventId: "dashboard-pending-message",
                  definitionId: eventDefinition.id,
                  targetType: eventDefinition.targetType,
                  targetId: profile.gameState.playerId,
                  createdMinute: 0,
                  dueMinute: 120,
                  status: "pending",
                  selectedChoiceId: null,
                  settlementId: null,
                  chainDepth: 0,
                  deferredOffline: false,
                },
              ],
            },
            personal: {
              ...profile.gameState.personal,
              operations: [
                {
                  operationId: "completed-first-job",
                  jobDefinitionId: "job.wash-vehicles",
                  startedMinute: 0,
                  dueMinute: 15,
                  rewardCents: 2_500,
                  status: "completed",
                  settlementId: "settlement:first-job",
                },
              ],
              vehicles: [
                {
                  vehicleId: "first-vehicle",
                  definitionId: "vehicle.bicycle",
                  purchasedMinute: 0,
                  cargoCapacityUnits: 1,
                  upgradeLevel: 0,
                  condition: 100,
                  assignedOperationId: null,
                },
              ],
              contacts: [
                ...profile.gameState.personal.contacts,
                {
                  id: "contact-second",
                  name: "Second Contact",
                  role: "Dispatcher",
                  metMinute: 0,
                },
                {
                  id: "contact-third",
                  name: "Third Contact",
                  role: "Supplier",
                  metMinute: 0,
                },
              ],
            },
          },
        },
      }),
    );

    expect(screen.queryByRole("heading", { name: "First steps" })).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Current campaign goal" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Contacts" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Property development" }),
    ).toBeInTheDocument();
    expect(screen.getByText(developmentProperty.name)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open Properties" }));
    expect(
      await screen.findByRole("heading", { name: "Property exchange" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Dashboard" }));
    await user.click(
      screen.getByRole("button", {
        name: `Open Messages for ${eventDefinition.headline}`,
      }),
    );
    expect(
      await screen.findByRole("heading", { name: "Decision inbox" }),
    ).toBeInTheDocument();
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

  it("shows dismissed staff as grouped read-only history and keeps them unavailable", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText("Profile name"), "Crew History");
    await user.click(
      screen.getByRole("button", { name: "Create local profile" }),
    );
    await screen.findByRole("heading", { name: "Welcome back, Crew History" });
    await user.click(screen.getByRole("button", { name: "Personnel" }));
    await screen.findByRole("heading", { name: "Crew and payroll" });
    const candidates = screen
      .getByRole("heading", { name: "Available candidates" })
      .closest<HTMLElement>(".panel")!;
    await user.click(
      within(candidates).getAllByRole("button", { name: "Hire" })[0]!,
    );
    await user.click(await screen.findByRole("button", { name: "Dismiss" }));

    const currentProfile = useAppStore.getState().activeProfile!;
    const former = currentProfile.gameState.workforceState.employees[0]!;
    act(() => {
      useAppStore.setState({
        activeProfile: {
          ...currentProfile,
          gameState: {
            ...currentProfile.gameState,
            workforceState: {
              ...currentProfile.gameState.workforceState,
              employees: [
                ...currentProfile.gameState.workforceState.employees,
                { ...former, employeeId: "employee-legacy-duplicate" },
              ],
            },
          },
        },
      });
    });
    expect(
      useAppStore.getState().activeProfile?.gameState.workforceState.employees,
    ).toHaveLength(2);

    const history = screen.getByText(/Employment history/);
    expect(history).toHaveTextContent("2 former records");
    await user.click(history);
    const formerRecord = history.closest("details")!;
    expect(
      within(formerRecord).queryByLabelText("Business assignment"),
    ).not.toBeInTheDocument();
    expect(within(formerRecord).getAllByText(/Former worker/)).toHaveLength(2);
    expect(
      within(candidates).queryByText("Maria Ortiz"),
    ).not.toBeInTheDocument();
  });
});
