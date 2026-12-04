import { useEffect, useState, type FormEvent } from "react";
import { exportProfile, prepareImport } from "../persistence/profiles";
import { nextProfileId } from "../application/profileManager";
import { LocalStoragePort } from "../persistence/storage";
import type { SaveEnvelope } from "../persistence/save";
import { useAppStore } from "../store/appStore";

type UpdateManifest = {
  appVersion: string;
  buildId: string;
  schemaVersion: number;
};

const apps = [
  { id: "dashboard", label: "Dashboard", icon: "▦", available: true },
  { id: "classifieds", label: "Classifieds", icon: "▤" },
  { id: "contacts", label: "Contacts", icon: "♧" },
  { id: "banking", label: "Banking", icon: "$" },
  { id: "city-map", label: "City Map", icon: "⌖" },
  { id: "messages", label: "Messages", icon: "✉" },
  { id: "properties", label: "Properties", icon: "⌂" },
  { id: "garage", label: "Garage", icon: "▱" },
  { id: "businesses", label: "Businesses", icon: "▥" },
  { id: "operations", label: "Operations", icon: "◷" },
  { id: "personnel", label: "Personnel", icon: "♙" },
  { id: "inventory", label: "Inventory", icon: "▣" },
  { id: "intelligence", label: "Intelligence", icon: "⌕" },
  { id: "legal", label: "Legal", icon: "§" },
  { id: "organization", label: "Organization", icon: "♜" },
  { id: "rankings", label: "Rankings", icon: "≡" },
  { id: "financials", label: "Financials", icon: "¢" },
  { id: "archives", label: "Archives", icon: "▧" },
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
                M03 creates an empty foundation profile. Gameplay begins in
                later milestones.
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
              onClick={() => setRoute(app.id)}
            >
              <span aria-hidden="true">{app.icon}</span>
              {app.label}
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
              This tab is read-only because the save writer is unavailable or
              another tab has a newer save. Reload the profile before
              continuing.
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
            <Dashboard envelope={activeProfile} />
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

function Dashboard({ envelope }: { envelope: SaveEnvelope }) {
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
  return (
    <section className="page-content" aria-labelledby="dashboard-heading">
      <p className="eyebrow">SAN PALMERA · PRIVATE NETWORK</p>
      <h1 id="dashboard-heading">
        Welcome back, <span>{envelope.profileName}</span>
      </h1>
      <p className="intro">
        Your local city desk is online. Management systems will appear as their
        milestones are implemented.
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
          value="Locked"
          detail="Available with the operations milestone"
        />
        <Stat
          label="PROFILE STATUS"
          value="Independent"
          detail="No affiliation selected"
        />
      </div>
      <div className="dashboard-columns">
        <section className="panel">
          <h2>City desk</h2>
          <p className="muted">
            The foundation is ready. Your story begins when the first playable
            systems arrive.
          </p>
          <div className="empty-state">
            No active jobs, businesses, or city reports yet.
          </div>
        </section>
        <section className="panel">
          <h2>System status</h2>
          <ul className="status-list">
            <li>
              <span className="status-dot" aria-hidden="true" /> Local profile
              saved
            </li>
            <li>
              <span className="status-dot" aria-hidden="true" /> Offline clock
              ready
            </li>
            <li>
              <span className="status-dot muted-dot" aria-hidden="true" /> Game
              systems unlock by milestone
            </li>
          </ul>
        </section>
      </div>
    </section>
  );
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
        APP {__APP_VERSION__} · BUILD {__BUILD_ID__} · SCHEMA 1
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
