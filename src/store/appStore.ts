import { create } from "zustand";
import {
  deleteProfile,
  createProfile,
  getProfiles,
  selectProfile,
  importProfile,
} from "../application/profileManager";
import { dispatchAndCommit, reconcileAndCommit } from "../application/profiles";
import { LocalStoragePort, WebLocksCoordinator } from "../persistence/storage";
import type { SaveEnvelope } from "../persistence/save";
import type { Command } from "../engine";

type ProfileRow = ReturnType<typeof getProfiles>[number];
type OfflineSummary = {
  eligibleGameMinutes: number;
  discardedWallMs: number;
} | null;

type AppState = {
  profiles: ProfileRow[];
  activeProfile: SaveEnvelope | null;
  route: string;
  loading: boolean;
  readOnly: boolean;
  error: string | null;
  offlineSummary: OfflineSummary;
  refreshProfiles: () => void;
  createLocalProfile: (
    profileName: string,
    difficulty: SaveEnvelope["difficulty"],
  ) => Promise<void>;
  selectLocalProfile: (profileId: string) => Promise<void>;
  issueCommand: (command: Command) => Promise<void>;
  checkpoint: (force?: boolean) => Promise<void>;
  deleteActiveProfile: () => Promise<void>;
  logout: () => void;
  importIntoNewProfile: (raw: string, profileId: string) => Promise<void>;
  dismissOfflineSummary: () => void;
  setRoute: (route: string) => void;
  clearError: () => void;
};

function adapters() {
  return {
    storage: new LocalStoragePort(window.localStorage),
    writer: new WebLocksCoordinator(window.navigator?.locks),
  };
}

export const useAppStore = create<AppState>((set, get) => ({
  profiles: [],
  activeProfile: null,
  route: "dashboard",
  loading: false,
  readOnly: false,
  error: null,
  offlineSummary: null,

  refreshProfiles() {
    try {
      set({ profiles: getProfiles(adapters().storage), error: null });
    } catch (error) {
      set({ profiles: [], readOnly: true, error: message(error) });
    }
  },

  async createLocalProfile(profileName, difficulty) {
    set({ loading: true, error: null });
    try {
      const { storage, writer } = adapters();
      const envelope = await createProfile({
        storage,
        writer,
        profileName,
        difficulty,
        wallNowMs: Date.now(),
      });
      set({
        activeProfile: envelope,
        profiles: getProfiles(storage),
        route: "dashboard",
        readOnly: false,
      });
    } catch (error) {
      const locked = isWriterError(error);
      set({ error: message(error), readOnly: locked });
      throw error;
    } finally {
      set({ loading: false });
    }
  },

  async selectLocalProfile(profileId) {
    set({ loading: true, error: null });
    try {
      const { storage, writer } = adapters();
      const row = getProfiles(storage).find(
        (profile) => profile.profileId === profileId,
      );
      if (!row?.envelope)
        throw new Error(row?.error ?? "Profile is unavailable.");
      const result = await selectProfile({
        storage,
        writer,
        envelope: row.envelope,
        wallNowMs: Date.now(),
      });
      set({
        activeProfile: result.envelope,
        profiles: getProfiles(storage),
        route: "dashboard",
        readOnly: false,
        offlineSummary:
          result.eligibleGameMinutes > 0 || result.discardedWallMs > 0
            ? {
                eligibleGameMinutes: result.eligibleGameMinutes,
                discardedWallMs: result.discardedWallMs,
              }
            : null,
      });
    } catch (error) {
      const rows = getProfiles(adapters().storage);
      const row = rows.find((profile) => profile.profileId === profileId);
      // The selected save is valid, but it could not be committed. Let the
      // player inspect it without making further unpersisted changes.
      const readOnly = Boolean(row?.envelope);
      set({
        error: message(error),
        readOnly,
        ...(readOnly && row?.envelope
          ? { activeProfile: row.envelope, profiles: rows, route: "dashboard" }
          : {}),
      });
      throw error;
    } finally {
      set({ loading: false });
    }
  },

  async issueCommand(command) {
    const envelope = get().activeProfile;
    if (!envelope || get().readOnly) return;
    set({ loading: true, error: null });
    try {
      const { storage, writer } = adapters();
      const result = await dispatchAndCommit({
        storage,
        writer,
        envelope,
        command,
        observedWallMs: Date.now(),
      });
      set({
        activeProfile: result.envelope,
        profiles: getProfiles(storage),
        error: result.commandError ?? null,
        readOnly: false,
      });
    } catch (error) {
      set({ error: message(error), readOnly: true });
    } finally {
      set({ loading: false });
    }
  },

  async checkpoint(force = false) {
    const envelope = get().activeProfile;
    if (!envelope || get().readOnly) return;
    const now = Date.now();
    if (!force && now - envelope.clock.lastCreditedWallMs < 15_000) return;
    try {
      const { storage, writer } = adapters();
      const result = await reconcileAndCommit({
        storage,
        writer,
        envelope,
        observedWallMs: now,
      });
      set({
        activeProfile: result.envelope,
        profiles: getProfiles(storage),
        error: null,
      });
    } catch (error) {
      set({ error: message(error), readOnly: true });
    }
  },

  async deleteActiveProfile() {
    const envelope = get().activeProfile;
    if (!envelope) return;
    set({ loading: true, error: null });
    try {
      const { storage, writer } = adapters();
      await deleteProfile({
        storage,
        writer,
        profileId: envelope.profileId,
        confirmed: true,
      });
      set({
        activeProfile: null,
        profiles: getProfiles(storage),
        route: "dashboard",
        readOnly: false,
      });
    } catch (error) {
      set({ error: message(error), readOnly: isWriterError(error) });
      throw error;
    } finally {
      set({ loading: false });
    }
  },

  logout() {
    set({
      activeProfile: null,
      route: "dashboard",
      readOnly: false,
      error: null,
      offlineSummary: null,
    });
    get().refreshProfiles();
  },

  async importIntoNewProfile(raw, profileId) {
    set({ loading: true, error: null });
    try {
      const { storage, writer } = adapters();
      const envelope = await importProfile({
        storage,
        writer,
        raw,
        destinationProfileId: profileId,
        wallNowMs: Date.now(),
      });
      set({
        activeProfile: envelope,
        profiles: getProfiles(storage),
        route: "dashboard",
        readOnly: false,
      });
    } catch (error) {
      set({ error: message(error), readOnly: isWriterError(error) });
      throw error;
    } finally {
      set({ loading: false });
    }
  },

  dismissOfflineSummary() {
    set({ offlineSummary: null });
  },
  setRoute(route) {
    set({ route });
  },
  clearError() {
    set({ error: null });
  },
}));

function message(error: unknown): string {
  const errorName =
    typeof error === "object" && error !== null && "name" in error
      ? String(error.name)
      : "";
  const errorMessage = error instanceof Error ? error.message : "";
  if (
    errorName === "QuotaExceededError" ||
    errorName === "NS_ERROR_DOM_QUOTA_REACHED" ||
    /quota exceeded/i.test(errorMessage)
  ) {
    return "Browser storage is full. Export your last committed save from Settings, then free space in this browser before saving again.";
  }
  return error instanceof Error
    ? error.message
    : "A local profile error occurred.";
}

function isWriterError(error: unknown): boolean {
  const text = message(error).toLowerCase();
  return (
    text.includes("writer") ||
    text.includes("lock") ||
    text.includes("revision changed") ||
    text.includes("exclusive browser writing")
  );
}
