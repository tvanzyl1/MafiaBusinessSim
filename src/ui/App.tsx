import { useEffect, useState, type FormEvent } from "react";
import { exportProfile, prepareImport } from "../persistence/profiles";
import { nextProfileId } from "../application/profileManager";
import {
  getDashboardAttentionItems,
  getDashboardCashOutlook,
  getPlayerDevelopmentProjects,
  visibleDashboardAttentionItems,
} from "../application/dashboard";
import { LocalStoragePort } from "../persistence/storage";
import type { SaveEnvelope } from "../persistence/save";
import { useAppStore } from "../store/appStore";
import { FALLBACK_OFFER_ID } from "../engine/personal";
import {
  getCampaignDashboardData,
  getDailyExpenseAmountCents,
} from "../engine";
import {
  LOAN_APR_BPS,
  LOAN_INSTALLMENT_COUNT,
  LOAN_MAX_PRINCIPAL_CENTS,
  LOAN_MONTH_MINUTES,
} from "../engine";
import type {
  BusinessCommand,
  Command,
  PersonalCommand,
  PropertyCommand,
  WorkforceCommand,
  EventCommand,
  OrganizationCommand,
  DevelopmentCommand,
  ManagementCommand,
  LoanCommand,
} from "../engine";
import { CityMap, Properties } from "./PropertyApps";
import { Businesses } from "./BusinessApps";
import { EventInbox, Intelligence, Legal } from "./EventApps";
import { OrganizationApp } from "./OrganizationApp";
import { ManagementApp, type ManagementAction } from "./ManagementApp";
import { CampaignApp, RankingsApp } from "./CampaignApp";
import { FinancialsApp } from "./FinancialsApp";
import { ArchivesApp } from "./ArchivesApp";
import {
  formatNavigationBadge,
  getNavigationBadges,
  navigationAccessibleName,
  type NavigationBadgeId,
} from "./navigationBadges";
import { EMPLOYEE_DEFINITIONS } from "../content/workforce";
import {
  CONTACT_DEFINITIONS,
  HOUSING_DEFINITIONS,
  JOB_DEFINITIONS,
  VEHICLE_DEFINITIONS,
} from "../content/personal";
import { PROPERTY_DEFINITIONS } from "../content/city";

type UpdateManifest = {
  appVersion: string;
  buildId: string;
  schemaVersion: number;
};

type PersonalAction = PersonalCommand extends infer Command
  ? Command extends { requestId: string }
    ? Omit<Command, "requestId">
    : never
  : never;

type PropertyAction = PropertyCommand extends infer Command
  ? Command extends { requestId: string }
    ? Omit<Command, "requestId">
    : never
  : never;

type BusinessAction = BusinessCommand extends infer Command
  ? Command extends { requestId: string }
    ? Omit<Command, "requestId">
    : never
  : never;

type WorkforceAction = WorkforceCommand extends infer Command
  ? Command extends { requestId: string }
    ? Omit<Command, "requestId">
    : never
  : never;
type EventAction = EventCommand extends infer Command
  ? Command extends { requestId: string }
    ? Omit<Command, "requestId">
    : never
  : never;
type OrganizationAction = OrganizationCommand extends infer Command
  ? Command extends { requestId: string }
    ? Omit<Command, "requestId">
    : never
  : never;

type DevelopmentAction = DevelopmentCommand extends infer Command
  ? Command extends { requestId: string }
    ? Omit<Command, "requestId">
    : never
  : never;

type ManagementViewAction = ManagementCommand extends infer Command
  ? Command extends { requestId: string }
    ? Omit<Command, "requestId">
    : never
  : never;
type LoanAction = LoanCommand extends infer Command
  ? Command extends { requestId: string }
    ? Omit<Command, "requestId">
    : never
  : never;

const apps = [
  { id: "dashboard", label: "Dashboard", icon: "▦", available: true },
  { id: "classifieds", label: "Classifieds", icon: "▤", available: true },
  { id: "contacts", label: "Contacts", icon: "♧", available: true },
  { id: "banking", label: "Banking", icon: "$", available: true },
  { id: "city-map", label: "City Map", icon: "⌖", available: true },
  { id: "messages", label: "Messages", icon: "✉", available: true },
  { id: "properties", label: "Properties", icon: "⌂", available: true },
  { id: "garage", label: "Garage", icon: "▱", available: true },
  { id: "businesses", label: "Businesses", icon: "▥", available: true },
  { id: "operations", label: "Operations", icon: "◷" },
  { id: "personnel", label: "Personnel", icon: "♙", available: true },
  { id: "management", label: "Management", icon: "▤", available: true },
  { id: "inventory", label: "Inventory", icon: "▣" },
  { id: "intelligence", label: "Intelligence", icon: "⌕", available: true },
  { id: "legal", label: "Legal", icon: "§", available: true },
  { id: "organization", label: "Organization", icon: "♜", available: true },
  { id: "campaign", label: "Campaign", icon: "✦", available: true },
  { id: "rankings", label: "Rankings", icon: "≡", available: true },
  { id: "financials", label: "Financials", icon: "¢", available: true },
  { id: "archives", label: "Archives", icon: "▧", available: true },
  { id: "settings", label: "Settings", icon: "⚙", available: true },
];

export function App() {
  const profiles = useAppStore((state) => state.profiles);
  const activeProfile = useAppStore((state) => state.activeProfile);
  const route = useAppStore((state) => state.route);
  const loading = useAppStore((state) => state.loading);
  const readOnly = useAppStore((state) => state.readOnly);
  const error = useAppStore((state) => state.error);
  const offlineSummary = useAppStore((state) => state.offlineSummary);
  const refreshProfiles = useAppStore((state) => state.refreshProfiles);
  const createLocalProfile = useAppStore((state) => state.createLocalProfile);
  const selectLocalProfile = useAppStore((state) => state.selectLocalProfile);
  const issueCommand = useAppStore((state) => state.issueCommand);
  const checkpoint = useAppStore((state) => state.checkpoint);
  const deleteActiveProfile = useAppStore((state) => state.deleteActiveProfile);
  const logout = useAppStore((state) => state.logout);
  const importIntoNewProfile = useAppStore(
    (state) => state.importIntoNewProfile,
  );
  const dismissOfflineSummary = useAppStore(
    (state) => state.dismissOfflineSummary,
  );
  const setRoute = useAppStore((state) => state.setRoute);
  const clearError = useAppStore((state) => state.clearError);
  const [newName, setNewName] = useState("");
  const [difficulty, setDifficulty] =
    useState<SaveEnvelope["difficulty"]>("standard");
  const [importDraft, setImportDraft] = useState<ReturnType<
    typeof prepareImport
  > | null>(null);
  const [update, setUpdate] = useState<UpdateManifest | null>(null);
  const [updateError, setUpdateError] = useState(false);
  const [exportNotice, setExportNotice] = useState("");
  const [selectedDistrictId, setSelectedDistrictId] =
    useState("district.southside");

  useEffect(() => {
    refreshProfiles();
  }, [refreshProfiles]);

  useEffect(() => {
    if (!activeProfile || readOnly) return;
    let busy = false;
    const tick = async () => {
      if (busy) return;
      busy = true;
      try {
        await checkpoint();
      } finally {
        busy = false;
      }
    };
    const interval = window.setInterval(tick, 15_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void checkpoint(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [activeProfile, readOnly, checkpoint]);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      try {
        const url = new URL(
          `${import.meta.env.BASE_URL}version.json`,
          window.location.href,
        );
        url.searchParams.set("_", String(Date.now()));
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 4_000);
        const response = await fetch(url, {
          cache: "no-store",
          signal: controller.signal,
        });
        window.clearTimeout(timeout);
        if (!response.ok) return;
        const candidate: unknown = await response.json();
        if (
          !cancelled &&
          isManifest(candidate) &&
          candidate.buildId !== __BUILD_ID__
        )
          setUpdate(candidate);
      } catch {
        if (!cancelled) setUpdateError(true);
      }
    };
    void check();
    const interval = window.setInterval(check, 5 * 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const profileRows = profiles;

  async function createProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearError();
    try {
      await createLocalProfile(newName, difficulty);
      setNewName("");
    } catch {
      // Store exposes the user-facing error.
    }
  }

  async function chooseProfile(profileId: string) {
    clearError();
    try {
      await selectLocalProfile(profileId);
    } catch {
      /* Error remains visible in the store. */
    }
  }

  function issuePersonal(command: PersonalAction | PropertyAction) {
    if (!activeProfile) return;
    void issueCommand({
      ...command,
      requestId: `ui:${activeProfile.profileId}:${command.type}:${activeProfile.revision}`,
    } as Command);
  }

  function issueBusiness(command: BusinessAction | WorkforceAction) {
    if (!activeProfile) return;
    void issueCommand({
      ...command,
      requestId: `ui:${activeProfile.profileId}:${command.type}:${activeProfile.revision}`,
    } as Command);
  }

  function issueWorkforce(command: WorkforceAction) {
    if (!activeProfile) return;
    void issueCommand({
      ...command,
      requestId: `ui:${activeProfile.profileId}:${command.type}:${activeProfile.revision}`,
    } as Command);
  }

  function issueEvent(command: EventAction) {
    if (!activeProfile) return;
    void issueCommand({
      ...command,
      requestId: `ui:${activeProfile.profileId}:${command.type}:${activeProfile.revision}`,
    } as Command);
  }

  function issueOrganization(command: OrganizationAction) {
    if (!activeProfile) return;
    void issueCommand({
      ...command,
      requestId: `ui:${activeProfile.profileId}:${command.type}:${activeProfile.revision}`,
    } as Command);
  }

  function issueDevelopment(command: DevelopmentAction) {
    if (!activeProfile) return;
    void issueCommand({
      ...command,
      requestId: `ui:${activeProfile.profileId}:${command.type}:${activeProfile.revision}`,
    } as Command);
  }

  function issueManagement(command: ManagementAction | ManagementViewAction) {
    if (!activeProfile) return;
    void issueCommand({
      ...command,
      requestId: `ui:${activeProfile.profileId}:${command.type}:${activeProfile.revision}`,
    } as Command);
  }

  function issueLoan(command: LoanAction) {
    if (!activeProfile) return;
    void issueCommand({
      ...command,
      requestId: `ui:${activeProfile.profileId}:${command.type}:${activeProfile.revision}`,
    } as Command);
  }

  async function readImport(file: File | undefined) {
    setImportDraft(null);
    if (!file) return;
    try {
      const prepared = prepareImport(
        await file.text(),
        nextProfileId(new LocalStoragePort(window.localStorage)),
        Date.now(),
      );
      setImportDraft(prepared);
      clearError();
    } catch (cause) {
      setImportDraft(null);
      useAppStore.setState({
        error:
          cause instanceof Error
            ? cause.message
            : "Import file could not be read.",
      });
    }
  }

  async function confirmImport() {
    if (!importDraft) return;
    try {
      await importIntoNewProfile(
        JSON.stringify(importDraft.envelope),
        importDraft.envelope.profileId,
      );
      setImportDraft(null);
    } catch {
      // Store exposes the user-facing error.
    }
  }

  function downloadSave() {
    if (!activeProfile) return;
    const body = exportProfile(activeProfile);
    const blobUrl = URL.createObjectURL(
      new Blob([body], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = safeFilename(activeProfile.profileName);
    link.click();
    URL.revokeObjectURL(blobUrl);
    setExportNotice("Export prepared from the last committed save.");
  }

  async function reloadForUpdate() {
    await checkpoint(true);
    const current = useAppStore.getState();
    if (current.error || current.readOnly) return;
    window.location.reload();
  }

  async function removeProfile() {
    if (!activeProfile) return;
    const confirmed = window.confirm(
      `Delete ${activeProfile.profileName} and its backups from this browser? This cannot be undone.`,
    );
    if (!confirmed) return;
    try {
      await deleteActiveProfile();
    } catch {
      /* Store exposes the error. */
    }
  }

  if (!activeProfile) {
    return (
      <main className="profile-gate">
        <header className="topbar">
          <a className="brand" href="#home">
            VICE-NET <span>1986</span>
          </a>
          <p className="system-status">
            <span className="status-light" aria-hidden="true" /> LOCAL PROFILE
            SELECTOR
          </p>
        </header>
        <section className="profile-layout" aria-labelledby="profile-heading">
          <div className="profile-intro">
            <p className="eyebrow">SAN PALMERA · PRIVATE NETWORK</p>
            <h1 id="profile-heading">
              Choose your <span>profile</span>
            </h1>
            <p>
              Local saves stay in this browser. There is no password or online
              account.
            </p>
          </div>
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
          <section className="panel" aria-labelledby="saved-profiles-heading">
            <h2 id="saved-profiles-heading">Saved profiles</h2>
            {profileRows.length === 0 ? (
              <p className="muted">No local profiles yet.</p>
            ) : (
              <ul className="profile-list">
                {profileRows.map((row) => (
                  <li key={row.profileId}>
                    <div>
                      <strong>
                        {row.envelope?.profileName ?? row.profileId}
                      </strong>
                      <small>
                        {row.error ??
                          (row.envelope
                            ? `${titleCase(row.envelope.difficulty)} · Day ${dayNumber(row.envelope.gameState.clockMinute)}`
                            : "Unavailable")}
                      </small>
                    </div>
                    <button
                      type="button"
                      disabled={loading || !row.envelope}
                      onClick={() => void chooseProfile(row.profileId)}
                    >
                      Select
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="panel" aria-labelledby="create-profile-heading">
            <h2 id="create-profile-heading">Create a profile</h2>
            <form
              onSubmit={(event) => void createProfile(event)}
              className="stack-form"
            >
              <label htmlFor="profile-name">Profile name</label>
              <input
                id="profile-name"
                value={newName}
                maxLength={80}
                onChange={(event) => setNewName(event.target.value)}
                required
                autoComplete="off"
              />
              <label htmlFor="difficulty">Difficulty</label>
              <select
                id="difficulty"
                value={difficulty}
                onChange={(event) =>
                  setDifficulty(
                    event.target.value as SaveEnvelope["difficulty"],
                  )
                }
              >
                <option value="casual">Casual</option>
                <option value="standard">Standard</option>
                <option value="ruthless">Ruthless</option>
                <option value="hardcore" disabled>
                  Hardcore (locked)
                </option>
              </select>
              <p className="muted">
                Personal work, city properties, and first businesses are
                available in the local simulation.
              </p>
              <button type="submit" disabled={loading || !newName.trim()}>
                Create local profile
              </button>
            </form>
          </section>
          <section className="panel" aria-labelledby="import-profile-heading">
            <h2 id="import-profile-heading">Import a profile</h2>
            <label className="file-label" htmlFor="import-file">
              Choose a save file
            </label>
            <input
              id="import-file"
              type="file"
              accept="application/json,.json"
              onChange={(event) => void readImport(event.target.files?.[0])}
            />
            {importDraft && (
              <div className="import-preview" aria-live="polite">
                <p>
                  <strong>Preview:</strong> {importDraft.preview.profileName},
                  Day {dayNumber(importDraft.preview.gameMinute)},{" "}
                  {titleCase(importDraft.preview.difficulty)}
                </p>
                <p className="muted">
                  Imports into a new slot and resets its real-time anchor to
                  now.
                </p>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void confirmImport()}
                >
                  Confirm import
                </button>
              </div>
            )}
          </section>
        </section>
        <Footer />
      </main>
    );
  }

  const activeApp = apps.find((app) => app.id === route) ?? apps[0]!;
  const navigationBadges = getNavigationBadges(activeProfile.gameState);
  const badgeAppIds = new Set<NavigationBadgeId>([
    "classifieds",
    "messages",
    "garage",
    "management",
    "legal",
  ]);
  return (
    <main className="desktop" aria-label="VICE-NET management desktop">
      <header className="topbar">
        <a
          className="brand"
          href="#dashboard"
          onClick={(event) => {
            event.preventDefault();
            setRoute("dashboard");
          }}
        >
          VICE-NET <span>1986</span>
        </a>
        <div className="system-status">
          <span className="status-light" aria-hidden="true" />{" "}
          {readOnly ? "READ-ONLY PROFILE" : "LOCAL SYSTEM · READY"}
        </div>
      </header>
      <div className="workspace">
        <nav className="sidebar" aria-label="VICE-NET applications">
          <p className="sidebar-title">APPLICATIONS</p>
          {apps.map((app) => (
            <button
              type="button"
              key={app.id}
              className={`nav-item ${route === app.id ? "selected" : ""}`}
              aria-current={route === app.id ? "page" : undefined}
              aria-label={
                badgeAppIds.has(app.id as NavigationBadgeId)
                  ? navigationAccessibleName(
                      app.id as NavigationBadgeId,
                      app.label,
                      navigationBadges[app.id as NavigationBadgeId],
                    )
                  : undefined
              }
              onClick={() => setRoute(app.id)}
            >
              <span aria-hidden="true">{app.icon}</span>
              {app.label}
              {badgeAppIds.has(app.id as NavigationBadgeId) &&
                navigationBadges[app.id as NavigationBadgeId] > 0 && (
                  <span className="nav-badge" aria-hidden="true">
                    {formatNavigationBadge(
                      navigationBadges[app.id as NavigationBadgeId],
                    )}
                  </span>
                )}
              {!app.available && (
                <span className="locked-mark" aria-label="Coming soon">
                  ·
                </span>
              )}
            </button>
          ))}
        </nav>
        <section className="workspace-main">
          <div className="profile-strip">
            <span>{activeProfile.profileName}</span>
            <span>{titleCase(activeProfile.difficulty)}</span>
            <button type="button" onClick={logout}>
              Switch profile
            </button>
          </div>
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
          {readOnly && (
            <p className="notice warning" role="status">
              This profile is read-only because this tab could not get the save
              lock or found a newer save. Close other game tabs, then reload
              this page and select the profile again.
            </p>
          )}
          {update && (
            <div className="notice update" role="status">
              <span>Version {update.appVersion} is ready.</span>
              <button
                type="button"
                disabled={readOnly}
                onClick={() => void reloadForUpdate()}
              >
                Save and reload
              </button>
            </div>
          )}
          {updateError && (
            <p className="visually-muted" role="status">
              Update check is unavailable while offline.
            </p>
          )}
          {offlineSummary && (
            <div className="notice summary" role="status">
              <span>
                Return summary: {offlineSummary.eligibleGameMinutes} game
                minutes credited; {formatWall(offlineSummary.discardedWallMs)}{" "}
                discarded by the difficulty cap.
              </span>
              <button type="button" onClick={dismissOfflineSummary}>
                Dismiss
              </button>
            </div>
          )}
          {route === "dashboard" ? (
            <Dashboard
              envelope={activeProfile}
              onOpenCampaign={() => setRoute("campaign")}
              onNavigate={setRoute}
            />
          ) : route === "city-map" ? (
            <CityMap
              envelope={activeProfile}
              selectedDistrictId={selectedDistrictId}
              onSelectDistrict={setSelectedDistrictId}
              onOpenProperties={() => setRoute("properties")}
            />
          ) : route === "properties" ? (
            <Properties
              envelope={activeProfile}
              selectedDistrictId={selectedDistrictId}
              onSelectDistrict={setSelectedDistrictId}
              loading={loading || readOnly}
              onCommand={issuePersonal}
              onDevelop={(propertyId) =>
                issueDevelopment({ type: "developProperty", propertyId })
              }
            />
          ) : route === "businesses" ? (
            <Businesses
              envelope={activeProfile}
              loading={loading || readOnly}
              onCommand={issueBusiness}
            />
          ) : route === "classifieds" ? (
            <Classifieds
              envelope={activeProfile}
              loading={loading || readOnly}
              onCommand={issuePersonal}
            />
          ) : route === "contacts" ? (
            <Contacts envelope={activeProfile} />
          ) : route === "garage" ? (
            <Garage
              envelope={activeProfile}
              loading={loading || readOnly}
              onCommand={issuePersonal}
              onMaintenance={issueWorkforce}
            />
          ) : route === "personnel" ? (
            <Personnel
              envelope={activeProfile}
              loading={loading || readOnly}
              onCommand={issueWorkforce}
            />
          ) : route === "management" ? (
            <ManagementApp
              envelope={activeProfile}
              onCommand={issueManagement}
              disabled={loading || readOnly}
            />
          ) : route === "messages" ? (
            <EventInbox
              envelope={activeProfile}
              loading={loading || readOnly}
              onCommand={issueEvent}
            />
          ) : route === "intelligence" ? (
            <Intelligence envelope={activeProfile} />
          ) : route === "legal" ? (
            <Legal
              envelope={activeProfile}
              loading={loading || readOnly}
              onCommand={issueEvent}
            />
          ) : route === "organization" ? (
            <OrganizationApp
              envelope={activeProfile}
              loading={loading || readOnly}
              onCommand={issueOrganization}
            />
          ) : route === "campaign" ? (
            <CampaignApp envelope={activeProfile} />
          ) : route === "rankings" ? (
            <RankingsApp envelope={activeProfile} />
          ) : route === "banking" ? (
            <Banking
              envelope={activeProfile}
              loading={loading || readOnly}
              onCommand={issuePersonal}
              onLoanCommand={issueLoan}
            />
          ) : route === "financials" ? (
            <FinancialsApp envelope={activeProfile} />
          ) : route === "archives" ? (
            <ArchivesApp envelope={activeProfile} />
          ) : route === "settings" ? (
            <section
              className="page-content"
              aria-labelledby="settings-heading"
            >
              <p className="eyebrow">VICE-NET / SETTINGS</p>
              <h1 id="settings-heading">Settings</h1>
              <div className="panel settings-panel">
                <h2>Profile and save</h2>
                <p>
                  Save schema {activeProfile.schemaVersion} · App{" "}
                  {activeProfile.gameVersion} · Build {activeProfile.buildId}
                </p>
                <div className="settings-actions">
                  <button type="button" onClick={downloadSave}>
                    Export committed save
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      document.getElementById("import-file-settings")?.click()
                    }
                  >
                    Import to a new profile
                  </button>
                </div>
                <label
                  htmlFor="import-file-settings"
                  className="visually-hidden"
                >
                  Choose JSON save file to import
                </label>
                <input
                  className="visually-hidden"
                  id="import-file-settings"
                  type="file"
                  accept="application/json,.json"
                  onChange={(event) => void readImport(event.target.files?.[0])}
                />
                {importDraft && (
                  <div className="import-preview" role="status">
                    <p>
                      Preview: {importDraft.preview.profileName}, Day{" "}
                      {dayNumber(importDraft.preview.gameMinute)}. Import
                      creates a new slot and resets the real-time anchor.
                    </p>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void confirmImport()}
                    >
                      Confirm import
                    </button>
                  </div>
                )}
                {exportNotice && <p role="status">{exportNotice}</p>}
                <button
                  type="button"
                  className="danger-button"
                  disabled={loading}
                  onClick={() => void removeProfile()}
                >
                  Delete this profile and its backups
                </button>
              </div>
              <div className="panel">
                <h2>Version</h2>
                <p>
                  App {__APP_VERSION__} · Build {__BUILD_ID__} · Save schema{" "}
                  {activeProfile.schemaVersion}
                </p>
                <p className="muted">
                  Update checks use the same site and do not block offline play.
                </p>
              </div>
            </section>
          ) : (
            <section
              className="page-content locked-page"
              aria-labelledby="locked-heading"
            >
              <p className="eyebrow">
                VICE-NET / {activeApp.label.toUpperCase()}
              </p>
              <h1 id="locked-heading">{activeApp.label}</h1>
              <div className="panel">
                <p className="lock-icon" aria-hidden="true">
                  {activeApp.icon}
                </p>
                <h2>Not available yet</h2>
                <p>
                  This application unlocks in a later milestone. No game
                  capability is active here.
                </p>
                <button type="button" onClick={() => setRoute("dashboard")}>
                  Return to Dashboard
                </button>
              </div>
            </section>
          )}
        </section>
      </div>
      <Footer />
    </main>
  );
}

function Dashboard({
  envelope,
  onOpenCampaign,
  onNavigate,
}: {
  envelope: SaveEnvelope;
  onOpenCampaign: () => void;
  onNavigate: (route: string) => void;
}) {
  const clockMinute = envelope.gameState.clockMinute;
  const wallMinute = (clockMinute + 480) % 1_440;
  const hour = Math.floor(wallMinute / 60)
    .toString()
    .padStart(2, "0");
  const minute = (wallMinute % 60).toString().padStart(2, "0");
  const day = dayNumber(clockMinute);
  const dayOfYear = (day - 1) % 365;
  const season =
    dayOfYear < 91
      ? "Spring"
      : dayOfYear < 182
        ? "Summer"
        : dayOfYear < 274
          ? "Autumn"
          : "Winter";
  const cash =
    envelope.gameState.accounts["account.player.cash"]?.balanceCents ?? 0;
  const personal = envelope.gameState.personal;
  const activeOperation = personal.operations.find(
    (operation) => operation.status === "active",
  );
  const activeJob = activeOperation
    ? JOB_DEFINITIONS.find((job) => job.id === activeOperation.jobDefinitionId)
    : null;
  const completedJob = personal.operations.some(
    (operation) => operation.status === "completed",
  );
  const firstSteps = [
    { label: "Complete your first job", complete: completedJob },
    { label: "Acquire transport", complete: personal.vehicles.length > 0 },
    { label: "Meet three contacts", complete: personal.contacts.length >= 3 },
  ].filter((step) => !step.complete);
  const activePersonalOperations = personal.operations.filter(
    (operation) => operation.status === "active",
  ).length;
  const activeSupplyRuns = envelope.gameState.workforceState.operations.filter(
    (operation) => operation.status === "active",
  ).length;
  const activeOperationCount = activePersonalOperations + activeSupplyRuns;
  const attentionItems = getDashboardAttentionItems(envelope.gameState);
  const visibleAttentionItems = visibleDashboardAttentionItems(
    envelope.gameState,
  );
  const hiddenAttentionCounts = attentionItems
    .slice(visibleAttentionItems.length)
    .reduce<Partial<Record<"messages" | "management" | "legal", number>>>(
      (counts, item) => {
        counts[item.application] = (counts[item.application] ?? 0) + 1;
        return counts;
      },
      {},
    );
  const attentionAppLabels = {
    messages: "Messages",
    management: "Management",
    legal: "Legal",
  } as const;
  const developmentProjects = getPlayerDevelopmentProjects(envelope.gameState);
  const cashOutlook = getDashboardCashOutlook(envelope.gameState);
  const hiddenObligationCounts = cashOutlook.obligations
    .slice(4)
    .reduce<Partial<Record<"banking" | "properties" | "personnel", number>>>(
      (counts, item) => {
        counts[item.application] = (counts[item.application] ?? 0) + 1;
        return counts;
      },
      {},
    );
  const campaign = getCampaignDashboardData(envelope.gameState);
  const activeChapter = campaign.chapters.find(
    (chapter) => chapter.id === campaign.activeChapterId,
  );
  return (
    <section className="page-content" aria-labelledby="dashboard-heading">
      <p className="eyebrow">SAN PALMERA · PRIVATE NETWORK</p>
      <h1 id="dashboard-heading">
        Welcome back, <span>{personal.playerName}</span>
      </h1>
      <p className="intro">
        You are independent in San Palmera. Take work, meet people and build up
        your options one decision at a time.
      </p>
      <div className="stats-grid">
        <Stat
          label="CITY CLOCK"
          value={`Day ${day} · ${hour}:${minute}`}
          detail={`${season} · 1980s`}
        />
        <Stat
          label="AVAILABLE CASH"
          value={formatMoney(cash)}
          detail="USD · local profile"
        />
        <Stat
          label="ACTIVE OPERATIONS"
          value={String(activeOperationCount)}
          detail={`${activePersonalOperations} personal · ${activeSupplyRuns} supply`}
        />
        <Stat
          label="PROFILE STATUS"
          value="Independent"
          detail="No affiliation selected"
        />
      </div>
      <div className="dashboard-columns">
        <section className="panel">
          <h2>Current campaign goal</h2>
          {activeChapter ? (
            <>
              <p>
                Chapter {activeChapter.chapter} · {activeChapter.title}
              </p>
              <p className="muted">{activeChapter.summary}</p>
            </>
          ) : (
            <p>Campaign complete. Continue building your citywide legacy.</p>
          )}
          <button type="button" onClick={onOpenCampaign}>
            View campaign goals
          </button>
        </section>
        <section className="panel">
          <h2>City desk</h2>
          <p className="muted">
            Local work is available through Classifieds. Job outcomes and
            payments settle on the city clock.
          </p>
          {activeOperation && activeJob ? (
            <div className="empty-state" role="status">
              <span>
                {activeJob.name} ·{" "}
                {remainingMinutes(activeOperation.dueMinute, clockMinute)} game
                minutes left
              </span>
            </div>
          ) : (
            <div className="empty-state">No personal job in progress.</div>
          )}
        </section>
        <section className="panel" aria-labelledby="attention-heading">
          <h2 id="attention-heading">Needs attention</h2>
          {visibleAttentionItems.length > 0 ? (
            <ul className="dashboard-attention-list">
              {visibleAttentionItems.map((item) => (
                <li key={item.id}>
                  <div>
                    <strong>{item.title}</strong>
                    <p className="muted">{item.detail}</p>
                    {item.dueMinute !== null && (
                      <small>
                        {remainingMinutes(item.dueMinute, clockMinute)} game
                        minutes left
                      </small>
                    )}
                  </div>
                  <button
                    type="button"
                    className="secondary"
                    aria-label={`Open ${attentionAppLabels[item.application]} for ${item.title}`}
                    onClick={() => onNavigate(item.application)}
                  >
                    {attentionAppLabels[item.application]}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty-state dashboard-empty">
              All clear. Nothing needs a response right now.
            </p>
          )}
          {Object.entries(hiddenAttentionCounts).map(([application, count]) => {
            const app = application as keyof typeof attentionAppLabels;
            return (
              <button
                key={app}
                type="button"
                className="dashboard-link"
                onClick={() => onNavigate(app)}
              >
                View {attentionAppLabels[app]} ({count})
              </button>
            );
          })}
        </section>
        {firstSteps.length > 0 && (
          <section className="panel">
            <h2>First steps</h2>
            <p className="muted">
              {3 - firstSteps.length} of 3 goals complete.
            </p>
            <ul className="status-list">
              {firstSteps.map((step) => (
                <li key={step.label}>
                  <Goal complete={false} label={step.label} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {developmentProjects.length > 0 && (
          <section className="panel" aria-labelledby="development-heading">
            <h2 id="development-heading">Property development</h2>
            <ul className="status-list">
              {developmentProjects.slice(0, 3).map((project) => (
                <li key={project.propertyId}>
                  <span>
                    <strong>{project.propertyName}</strong>
                    <span className="muted dashboard-project-time">
                      Completion in{" "}
                      {remainingMinutes(project.dueMinute, clockMinute)} game
                      minutes
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="dashboard-link"
              onClick={() => onNavigate("properties")}
            >
              Open Properties
            </button>
          </section>
        )}
        <section className="panel" aria-labelledby="cash-outlook-heading">
          <h2 id="cash-outlook-heading">Cash outlook</h2>
          <p className="muted">
            Fixed home costs and scheduled payments. Variable business costs are
            not forecast here.
          </p>
          <p>{HOUSING_DEFINITIONS[personal.housingId].name}</p>
          <dl className="dashboard-cash-summary">
            <div>
              <dt>Total tracked arrears</dt>
              <dd>{formatMoney(cashOutlook.totalArrearsCents)}</dd>
            </div>
            <div>
              <dt>Daily home costs</dt>
              <dd>{formatMoney(cashOutlook.dailyPersonalCostsCents)} / day</dd>
            </div>
            <div>
              <dt>
                Average personal cash received
                {cashOutlook.incomeDays > 0 &&
                  ` · last ${cashOutlook.incomeDays} full game days`}
              </dt>
              <dd>
                {cashOutlook.incomeAverageCents === null
                  ? cashOutlook.incomeDays === 0
                    ? "Available after one full game day"
                    : "Unavailable: total exceeds safe currency limits"
                  : `${formatMoney(cashOutlook.incomeAverageCents)} / day`}
              </dd>
            </div>
          </dl>
          <h3>Scheduled payments · next 24 game hours</h3>
          {cashOutlook.obligations.length > 0 ? (
            <>
              <ul className="dashboard-obligation-list">
                {cashOutlook.obligations.slice(0, 4).map((obligation) => (
                  <li key={obligation.id}>
                    <span>
                      <strong>{obligation.label}</strong>
                      <small>
                        {obligation.fundingSource} · due in{" "}
                        {remainingMinutes(obligation.dueMinute, clockMinute)}{" "}
                        game minutes
                      </small>
                    </span>
                    <strong>{formatMoney(obligation.amountCents)}</strong>
                  </li>
                ))}
              </ul>
              {cashOutlook.obligations.length > 4 && (
                <p className="muted">
                  {cashOutlook.obligations.length - 4} more scheduled payments
                  are due in this window.
                </p>
              )}
              {Object.entries(hiddenObligationCounts).map(
                ([application, count]) => (
                  <button
                    key={application}
                    type="button"
                    className="dashboard-link"
                    onClick={() => onNavigate(application)}
                  >
                    View {titleCase(application)} ({count})
                  </button>
                ),
              )}
              <p>
                Known total:{" "}
                <strong>
                  {cashOutlook.obligationsTotalCents === null
                    ? "Unavailable: total exceeds safe currency limits"
                    : formatMoney(cashOutlook.obligationsTotalCents)}
                </strong>
              </p>
              <p className="muted">
                Business payroll is paid from business funds, not personal cash.
              </p>
            </>
          ) : (
            <p className="empty-state dashboard-empty">
              No fixed payments are scheduled in the next 24 game hours.
            </p>
          )}
          <button
            type="button"
            className="dashboard-link"
            onClick={() => onNavigate("financials")}
          >
            Open Financials
          </button>
        </section>
        <section className="panel">
          <h2>System status</h2>
          <ul className="status-list">
            <li>
              <span className="status-dot" aria-hidden="true" /> Local profile
              saved
            </li>
            <li>
              <span className="status-dot" aria-hidden="true" /> Personal clock
              and expenses active
            </li>
            <li>
              <span className="status-dot" aria-hidden="true" /> Crew hiring and
              timed supply logistics are available
            </li>
          </ul>
        </section>
      </div>
    </section>
  );
}

function Goal({ complete, label }: { complete: boolean; label: string }) {
  return (
    <>
      <span
        className={`status-dot ${complete ? "" : "muted-dot"}`}
        aria-hidden="true"
      />{" "}
      {complete ? "Complete" : "Next"}: {label}
    </>
  );
}

function Classifieds({
  envelope,
  loading,
  onCommand,
}: {
  envelope: SaveEnvelope;
  loading: boolean;
  onCommand: (command: PersonalAction) => void;
}) {
  const state = envelope.gameState;
  const activeOperation = state.personal.operations.find(
    (operation) => operation.status === "active",
  );
  const activeJob = activeOperation
    ? JOB_DEFINITIONS.find((job) => job.id === activeOperation.jobDefinitionId)
    : undefined;
  const operationActive = activeOperation !== undefined;
  const contacts = new Set(
    state.personal.contacts.map((contact) => contact.id),
  );
  const maxCapacity = Math.max(
    0,
    ...state.personal.vehicles.map((vehicle) => vehicle.cargoCapacityUnits),
  );
  const fallbackAvailable = envelope.difficulty !== "hardcore";
  return (
    <section className="page-content" aria-labelledby="classifieds-heading">
      <p className="eyebrow">VICE-NET / CLASSIFIEDS</p>
      <h1 id="classifieds-heading">Local work</h1>
      <p className="intro">
        Offers are local, time-limited work. One personal job can run at a time;
        payment is recorded when it completes.
      </p>
      {activeOperation && activeJob && (
        <p className="notice warning" role="status">
          {activeJob.name}:{" "}
          {remainingMinutes(activeOperation.dueMinute, state.clockMinute)} game
          minutes remaining. Payment is recorded at completion.
        </p>
      )}
      {!fallbackAvailable && (
        <p className="notice warning" role="status">
          Guaranteed fallback work is unavailable on Hardcore.
        </p>
      )}
      <div className="job-list">
        {fallbackAvailable && (
          <article className="panel job-card">
            <p className="eyebrow">GUARANTEED FALLBACK</p>
            <h2>
              {JOB_DEFINITIONS.find((job) => job.guaranteedFallback)!.name}
            </h2>
            <p>
              {
                JOB_DEFINITIONS.find((job) => job.guaranteedFallback)!
                  .description
              }
            </p>
            <p>
              {
                JOB_DEFINITIONS.find((job) => job.guaranteedFallback)!
                  .durationMinutes
              }{" "}
              game minutes ·{" "}
              {formatMoney(
                JOB_DEFINITIONS.find((job) => job.guaranteedFallback)!
                  .rewardCents,
              )}
            </p>
            <button
              type="button"
              disabled={loading || operationActive}
              onClick={() =>
                onCommand({ type: "startJob", offerId: FALLBACK_OFFER_ID })
              }
            >
              Start fallback job
            </button>
          </article>
        )}
        {state.personal.offers.map((offer) => {
          const job = JOB_DEFINITIONS.find(
            (definition) => definition.id === offer.definitionId,
          )!;
          const hasContacts = job.requirementContactIds.every((id) =>
            contacts.has(id),
          );
          const hasVehicle = maxCapacity >= job.minimumCargoCapacityUnits;
          return (
            <article className="panel job-card" key={offer.offerId}>
              <p className="eyebrow">
                OFFER · EXPIRES DAY {dayNumber(offer.expiresAtMinute)}
              </p>
              <h2>{job.name}</h2>
              <p>{job.description}</p>
              <p>
                {job.durationMinutes} game minutes ·{" "}
                {formatMoney(job.rewardCents)}
              </p>
              {!hasContacts && (
                <p className="muted">Meet the required contact first.</p>
              )}
              {!hasVehicle && (
                <p className="muted">
                  Requires transport with {job.minimumCargoCapacityUnits} cargo
                  unit.
                </p>
              )}
              <button
                type="button"
                disabled={
                  loading || operationActive || !hasContacts || !hasVehicle
                }
                onClick={() =>
                  onCommand({ type: "startJob", offerId: offer.offerId })
                }
              >
                Accept job
              </button>
            </article>
          );
        })}
      </div>
      {state.personal.offers.length === 0 && (
        <p className="empty-state">
          No rotating offers right now. Check back after the next daily refresh.
        </p>
      )}
    </section>
  );
}

function Contacts({ envelope }: { envelope: SaveEnvelope }) {
  const known = new Map(
    envelope.gameState.personal.contacts.map((contact) => [
      contact.id,
      contact,
    ]),
  );
  return (
    <section className="page-content" aria-labelledby="contacts-heading">
      <p className="eyebrow">VICE-NET / CONTACTS</p>
      <h1 id="contacts-heading">Local network</h1>
      <p className="intro">
        Contacts can open new work. Your local network grows through completed
        jobs.
      </p>
      <div className="contact-list">
        {envelope.gameState.personal.contacts.map((contact) => (
          <article className="panel" key={contact.id}>
            <h2>{contact.name}</h2>
            <p>{contact.role}</p>
            <small>Met on Day {dayNumber(contact.metMinute)}</small>
          </article>
        ))}
      </div>
      <p className="muted">
        {CONTACT_DEFINITIONS.length - known.size} more local connections can be
        discovered.
      </p>
    </section>
  );
}

function Personnel({
  envelope,
  loading,
  onCommand,
}: {
  envelope: SaveEnvelope;
  loading: boolean;
  onCommand: (command: WorkforceAction) => void;
}) {
  const state = envelope.gameState;
  const candidates = EMPLOYEE_DEFINITIONS.filter(
    (d) => !state.workforceState.employees.some((e) => e.definitionId === d.id),
  );
  const businesses = state.businessState.businesses.filter(
    (b) => b.status === "active" && b.ownerId === state.playerId,
  );
  const arrears = state.workforceState.payrollArrearsCents;
  const employeeGroups = Array.from(
    state.workforceState.employees.reduce((groups, employee) => {
      const group = groups.get(employee.definitionId) ?? [];
      group.push(employee);
      groups.set(employee.definitionId, group);
      return groups;
    }, new Map<string, typeof state.workforceState.employees>()),
  );
  return (
    <section className="page-content" aria-labelledby="personnel-heading">
      <p className="eyebrow">VICE-NET / PERSONNEL</p>
      <h1 id="personnel-heading">Crew and payroll</h1>
      <p className="intro">
        Hire staff, supervisors and managers. Assign each person to one active
        business; wages are due daily. Managers can run bounded policies from
        the Management app.
      </p>
      <div className="panel">
        <h2>Available candidates</h2>
        {candidates.length ? (
          <ul className="profile-list">
            {candidates.map((d) => (
              <li key={d.id}>
                <div>
                  <strong>
                    {d.name} · {d.role}
                  </strong>
                  <small>{formatMoney(d.dailyWageCents)} daily</small>
                </div>
                <button
                  disabled={loading}
                  onClick={() =>
                    onCommand({ type: "recruitEmployee", definitionId: d.id })
                  }
                >
                  Hire
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No candidates available.</p>
        )}
      </div>
      <div className="panel">
        <h2>Payroll arrears</h2>
        <p>{formatMoney(arrears)} USD</p>
        <p className="muted">
          Unpaid wages remain owed after reassignment or dismissal.
        </p>
      </div>
      <div className="job-list">
        {employeeGroups.map(([definitionId, records]) => {
          const definition = EMPLOYEE_DEFINITIONS.find(
            (d) => d.id === definitionId,
          )!;
          const activeRecords = records.filter(
            (record) => record.status === "active",
          );
          const formerRecords = records.filter(
            (record) => record.status === "dismissed",
          );
          return (
            <article className="panel job-card" key={definitionId}>
              <p className="eyebrow">
                {activeRecords.length > 0 ? "ACTIVE" : "FORMER STAFF"} ·{" "}
                {definition.role}
              </p>
              <h2>{definition.name}</h2>
              {activeRecords.map((employee) => (
                <section className="employee-term" key={employee.employeeId}>
                  <p>
                    Active employment · {formatMoney(definition.dailyWageCents)}{" "}
                    daily · personal arrears{" "}
                    {formatMoney(employee.payrollArrearsCents)}
                  </p>
                  <label htmlFor={`assignment-${employee.employeeId}`}>
                    Business assignment
                  </label>
                  <select
                    id={`assignment-${employee.employeeId}`}
                    disabled={loading || employee.assignedOperationId !== null}
                    value={employee.assignedBusinessId ?? ""}
                    onChange={(event) =>
                      onCommand({
                        type: "assignEmployee",
                        employeeId: employee.employeeId,
                        businessId: event.target.value || null,
                      })
                    }
                  >
                    <option value="">Unassigned</option>
                    {businesses.map((business) => (
                      <option
                        value={business.businessId}
                        key={business.businessId}
                      >
                        {business.name}
                      </option>
                    ))}
                  </select>
                  {employee.payrollArrearsCents > 0 && (
                    <button
                      disabled={
                        loading ||
                        state.accounts["account.player.cash"]!.balanceCents <
                          employee.payrollArrearsCents
                      }
                      onClick={() =>
                        onCommand({
                          type: "payPayrollArrears",
                          employeeId: employee.employeeId,
                          amountCents: employee.payrollArrearsCents,
                        })
                      }
                    >
                      Pay arrears
                    </button>
                  )}
                  <button
                    disabled={loading || employee.assignedOperationId !== null}
                    onClick={() =>
                      onCommand({
                        type: "dismissEmployee",
                        employeeId: employee.employeeId,
                      })
                    }
                  >
                    Dismiss
                  </button>
                </section>
              ))}
              {formerRecords.length > 0 && (
                <details className="employee-history">
                  <summary>
                    Employment history · {formerRecords.length} former record
                    {formerRecords.length === 1 ? "" : "s"}
                  </summary>
                  {formerRecords.map((employee) => (
                    <div className="employee-term" key={employee.employeeId}>
                      <p>
                        Former {employee.role.replaceAll("_", " ")} · hired Day{" "}
                        {dayNumber(employee.hiredMinute)} ·{" "}
                        {formatMoney(definition.dailyWageCents)} daily ·
                        personal arrears{" "}
                        {formatMoney(employee.payrollArrearsCents)}
                      </p>
                      <p className="muted">No active business assignment</p>
                      {employee.payrollArrearsCents > 0 && (
                        <button
                          disabled={
                            loading ||
                            state.accounts["account.player.cash"]!
                              .balanceCents < employee.payrollArrearsCents
                          }
                          onClick={() =>
                            onCommand({
                              type: "payPayrollArrears",
                              employeeId: employee.employeeId,
                              amountCents: employee.payrollArrearsCents,
                            })
                          }
                        >
                          Pay arrears
                        </button>
                      )}
                    </div>
                  ))}
                </details>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function Garage({
  envelope,
  loading,
  onCommand,
  onMaintenance,
}: {
  envelope: SaveEnvelope;
  loading: boolean;
  onCommand: (command: PersonalAction) => void;
  onMaintenance: (command: WorkforceAction) => void;
}) {
  const state = envelope.gameState;
  const cash = state.accounts["account.player.cash"]?.balanceCents ?? 0;
  const owned = new Map(
    state.personal.vehicles.map((vehicle) => [vehicle.definitionId, vehicle]),
  );
  return (
    <section className="page-content" aria-labelledby="garage-heading">
      <p className="eyebrow">VICE-NET / GARAGE</p>
      <h1 id="garage-heading">Transport</h1>
      <p className="intro">
        Transport is an owned asset. Job requirements are checked before an
        assignment starts.
      </p>
      <div className="job-list">
        {VEHICLE_DEFINITIONS.map((vehicle) => {
          const instance = owned.get(vehicle.id);
          return (
            <article className="panel job-card" key={vehicle.id}>
              <p className="eyebrow">
                {instance?.cargoCapacityUnits ?? vehicle.cargoCapacityUnits}{" "}
                CARGO UNIT
                {(instance?.cargoCapacityUnits ??
                  vehicle.cargoCapacityUnits) === 1
                  ? ""
                  : "S"}
              </p>
              <h2>{vehicle.name}</h2>
              <p>{vehicle.description}</p>
              <p>
                {instance
                  ? `Owned · purchased Day ${dayNumber(instance.purchasedMinute)} · condition ${instance.condition}%`
                  : formatMoney(vehicle.purchasePriceCents)}
              </p>
              {!instance && (
                <button
                  type="button"
                  disabled={loading || cash < vehicle.purchasePriceCents}
                  onClick={() =>
                    onCommand({
                      type: "purchaseVehicle",
                      vehicleDefinitionId: vehicle.id,
                    })
                  }
                >
                  {cash < vehicle.purchasePriceCents
                    ? "Not enough cash"
                    : `Purchase ${vehicle.name}`}
                </button>
              )}
              {instance && (
                <button
                  type="button"
                  disabled={
                    loading ||
                    instance.condition === 100 ||
                    instance.assignedOperationId !== null ||
                    cash < (100 - instance.condition) * 100
                  }
                  onClick={() =>
                    onMaintenance({
                      type: "maintainVehicle",
                      vehicleId: instance.vehicleId,
                    })
                  }
                >
                  Maintain · {formatMoney((100 - instance.condition) * 100)}
                </button>
              )}
              {instance && vehicle.upgrade && instance.upgradeLevel === 0 && (
                <button
                  type="button"
                  disabled={
                    loading ||
                    instance.assignedOperationId !== null ||
                    cash < vehicle.upgrade.costCents
                  }
                  onClick={() =>
                    onCommand({
                      type: "upgradeVehicle",
                      vehicleId: instance.vehicleId,
                    })
                  }
                >
                  Upgrade cargo · {formatMoney(vehicle.upgrade.costCents)}
                </button>
              )}
              {instance?.upgradeLevel === 1 && (
                <p>Maximum cargo upgrade installed.</p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function Banking({
  envelope,
  loading,
  onCommand,
  onLoanCommand,
}: {
  envelope: SaveEnvelope;
  loading: boolean;
  onCommand: (command: PersonalAction) => void;
  onLoanCommand: (command: LoanAction) => void;
}) {
  const [loanAmount, setLoanAmount] = useState("25000");
  const state = envelope.gameState;
  const personal = state.personal;
  const cash = state.accounts["account.player.cash"]?.balanceCents ?? 0;
  const baseHousing = HOUSING_DEFINITIONS[personal.housingId];
  const rentCents = personal.homePropertyId
    ? 0
    : getDailyExpenseAmountCents(
        personal.housingId,
        personal.difficulty,
        "rent",
      );
  const livingCents = getDailyExpenseAmountCents(
    personal.housingId,
    personal.difficulty,
    "living",
  );
  const payAmount = Math.min(cash, personal.arrearsCents);
  const activeLoan = state.loanState.loans.find(
    (loan) => loan.status === "active",
  );
  const requestedLoanCents = Number(loanAmount) * 100;
  const canRequestLoan =
    Number.isSafeInteger(requestedLoanCents) &&
    requestedLoanCents > 0 &&
    requestedLoanCents <= LOAN_MAX_PRINCIPAL_CENTS;
  const loanArrearsPayment = Math.min(cash, activeLoan?.arrearsCents ?? 0);
  return (
    <section className="page-content" aria-labelledby="banking-heading">
      <p className="eyebrow">VICE-NET / BANKING</p>
      <h1 id="banking-heading">Cash and obligations</h1>
      <div className="panel settings-panel">
        <h2>Available cash</h2>
        <p className="money-value">{formatMoney(cash)} USD</p>
        <p className="muted">
          This view tracks personal cash, housing costs, and loan obligations.
        </p>
      </div>
      <div className="panel settings-panel loan-panel">
        <h2>Business loan</h2>
        <p>
          One active loan at a time · maximum{" "}
          {formatMoney(LOAN_MAX_PRINCIPAL_CENTS)}· {LOAN_APR_BPS / 100}% APR ·{" "}
          {LOAN_INSTALLMENT_COUNT} monthly game-time installments over{" "}
          {LOAN_MONTH_MINUTES / 1_440}-day game months.
        </p>
        {!activeLoan ? (
          <div className="loan-request">
            <label htmlFor="loan-amount">Borrow amount (USD)</label>
            <input
              id="loan-amount"
              type="number"
              min="0.01"
              max={LOAN_MAX_PRINCIPAL_CENTS / 100}
              step="0.01"
              value={loanAmount}
              onChange={(event) => setLoanAmount(event.target.value)}
            />
            <button
              type="button"
              disabled={loading || !canRequestLoan}
              onClick={() =>
                onLoanCommand({
                  type: "takeLoan",
                  amountCents: Math.round(requestedLoanCents),
                })
              }
            >
              Borrow {canRequestLoan ? formatMoney(requestedLoanCents) : ""}
            </button>
          </div>
        ) : (
          <div className="loan-details">
            <dl>
              <div>
                <dt>Original principal</dt>
                <dd>{formatMoney(activeLoan.principalCents)}</dd>
              </div>
              <div>
                <dt>Outstanding principal</dt>
                <dd>{formatMoney(activeLoan.outstandingPrincipalCents)}</dd>
              </div>
              <div>
                <dt>Overdue installments</dt>
                <dd>{formatMoney(activeLoan.arrearsCents)}</dd>
              </div>
              <div>
                <dt>Installments processed</dt>
                <dd>
                  {activeLoan.installmentsProcessed} of {LOAN_INSTALLMENT_COUNT}
                </dd>
              </div>
            </dl>
            {activeLoan.nextPaymentMinute !== null ? (
              <p>
                Next payment: game Day {dayNumber(activeLoan.nextPaymentMinute)}
                . Interest is calculated monthly on remaining principal.
              </p>
            ) : (
              <p>
                The scheduled term is complete; overdue amounts remain payable.
              </p>
            )}
            {loanArrearsPayment > 0 && (
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  onLoanCommand({
                    type: "payLoanArrears",
                    loanId: activeLoan.loanId,
                    amountCents: loanArrearsPayment,
                  })
                }
              >
                Pay loan arrears · {formatMoney(loanArrearsPayment)}
              </button>
            )}
          </div>
        )}
        <p className="muted">
          Installments debit cash only when the full amount is available. Missed
          amounts become non-compounding arrears; cash never becomes negative.
        </p>
      </div>
      <div className="panel settings-panel">
        <h2>Daily expenses</h2>
        <p>
          {personal.homePropertyId
            ? (PROPERTY_DEFINITIONS.find(
                (property) => property.id === personal.homePropertyId,
              )?.name ?? "Owned residence")
            : baseHousing.name}
        </p>
        <ul>
          <li>Rent: {formatMoney(rentCents)} per day</li>
          <li>Basic living costs: {formatMoney(livingCents)} per day</li>
        </ul>
        <p>Unpaid costs become arrears; cash never goes below zero.</p>
      </div>
      <div className="panel settings-panel">
        <h2>Arrears</h2>
        <p className="money-value">{formatMoney(personal.arrearsCents)}</p>
        {payAmount > 0 && (
          <button
            type="button"
            disabled={loading}
            onClick={() =>
              onCommand({ type: "payArrears", amountCents: payAmount })
            }
          >
            Pay {formatMoney(payAmount)}
          </button>
        )}
        {personal.arrearsCents > 0 &&
          personal.housingId === "housing.southside-apartment" && (
            <div className="import-preview">
              <p>
                Recovery option: move to the lower-rent motel. This changes
                future rent; existing arrears remain due.
              </p>
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  onCommand({
                    type: "changeHousing",
                    housingId: "housing.motel",
                  })
                }
              >
                Move to motel
              </button>
            </div>
          )}
      </div>
    </section>
  );
}

function remainingMinutes(dueMinute: number, currentMinute: number): number {
  return Math.max(0, dueMinute - currentMinute);
}

function Stat({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <article className="stat-card">
      <p>{label}</p>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function Footer() {
  return (
    <footer className="taskbar">
      <span>NEON SYNDICATE: 1986</span>
      <span>
        APP {__APP_VERSION__} · BUILD {__BUILD_ID__} · SCHEMA{" "}
        {__SCHEMA_VERSION__}
      </span>
    </footer>
  );
}

function dayNumber(gameMinute: number): number {
  return Math.floor(gameMinute / 1_440) + 1;
}

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatMoney(cents: number): string {
  const dollars = Math.floor(cents / 100);
  const remainder = Math.abs(cents % 100)
    .toString()
    .padStart(2, "0");
  return `$${dollars.toLocaleString("en-US")}.${remainder}`;
}

function formatWall(milliseconds: number): string {
  const totalMinutes = Math.floor(milliseconds / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h ${minutes}m`;
}

function safeFilename(name: string): string {
  const safe =
    name
      .normalize("NFKD")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "profile";
  return `neon-syndicate-${safe}.json`;
}

function isManifest(value: unknown): value is UpdateManifest {
  if (typeof value !== "object" || value === null) return false;
  const manifest = value as Record<string, unknown>;
  return (
    typeof manifest.appVersion === "string" &&
    typeof manifest.buildId === "string" &&
    Number.isSafeInteger(manifest.schemaVersion)
  );
}
