import { reconcileAndCommit } from "./profiles";
import type { Difficulty } from "./clock";
import { createInitialState } from "../engine";
import {
  commitProfile,
  deleteProfile as removeProfile,
  listProfiles,
  prepareImport,
} from "../persistence/profiles";
import type { SaveEnvelope } from "../persistence/save";
import type { StoragePort, WriterCoordinator } from "../persistence/storage";
import { STARTING_CASH_DOLLARS } from "../content/personal";

export function nextProfileId(storage: StoragePort): string {
  const ids = listProfiles(storage).map(({ profileId }) => profileId);
  let maximum = 0;
  for (const id of ids) {
    const match = /^profile-(\d+)$/.exec(id);
    if (match?.[1]) maximum = Math.max(maximum, Number(match[1]));
  }
  return `profile-${String(maximum + 1).padStart(3, "0")}`;
}

export async function createProfile(input: {
  storage: StoragePort;
  writer: WriterCoordinator;
  profileName: string;
  difficulty: Difficulty;
  wallNowMs: number;
}): Promise<SaveEnvelope> {
  const profileName = input.profileName.trim();
  if (!profileName || profileName.length > 80)
    throw new Error("Enter a profile name between 1 and 80 characters.");
  const profileId = nextProfileId(input.storage);
  const startingCashCents = startingCashForDifficulty(input.difficulty);
  const state = createInitialState({
    seed: 1986,
    startingCashCents,
    playerName: profileName,
    difficulty: input.difficulty,
  });
  if (!state.ok) throw new Error(state.error.message);
  const envelope: SaveEnvelope = {
    format: "neon-syndicate-save",
    schemaVersion: 10,
    contentVersion: "10",
    gameVersion: __APP_VERSION__,
    buildId: __BUILD_ID__,
    profileId,
    profileName,
    createdAtWallMs: input.wallNowMs,
    updatedAtWallMs: input.wallNowMs,
    revision: 0,
    difficulty: input.difficulty,
    clock: {
      lastCreditedWallMs: input.wallNowMs,
      remainderMs: 0,
      gameMinuteMs: 5_000,
    },
    gameState: state.value,
  };
  await commitProfile(input.storage, input.writer, envelope, null);
  return envelope;
}

export function startingCashForDifficulty(difficulty: Difficulty): number {
  const startingDollars = {
    ...STARTING_CASH_DOLLARS,
  } satisfies Record<Difficulty, number>;
  return startingDollars[difficulty] * 100;
}

export async function selectProfile(input: {
  storage: StoragePort;
  writer: WriterCoordinator;
  envelope: SaveEnvelope;
  wallNowMs: number;
}) {
  return reconcileAndCommit({
    storage: input.storage,
    writer: input.writer,
    envelope: input.envelope,
    observedWallMs: input.wallNowMs,
  });
}

export async function importProfile(input: {
  storage: StoragePort;
  writer: WriterCoordinator;
  raw: string;
  destinationProfileId: string;
  wallNowMs: number;
}): Promise<SaveEnvelope> {
  const prepared = prepareImport(
    input.raw,
    input.destinationProfileId,
    input.wallNowMs,
  );
  await commitProfile(input.storage, input.writer, prepared.envelope, null);
  return prepared.envelope;
}

export async function deleteProfile(input: {
  storage: StoragePort;
  writer: WriterCoordinator;
  profileId: string;
  confirmed: boolean;
}): Promise<void> {
  if (!input.confirmed) throw new Error("Profile deletion was not confirmed.");
  await removeProfile(input.storage, input.writer, input.profileId, true);
}

export function getProfiles(storage: StoragePort) {
  return listProfiles(storage);
}
