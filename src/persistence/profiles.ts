import { decodeSave, validateEnvelope, type SaveEnvelope } from "./save";
import {
  BACKUP_KEY_PREFIX,
  BACKUP_LIMIT,
  backupKey,
  listStoredProfileIds,
  primaryKey,
  type StoragePort,
  type WriterCoordinator,
} from "./storage";

export type CommitResult = { envelope: SaveEnvelope; backupCreated: boolean };

export async function commitProfile(
  storage: StoragePort,
  writer: WriterCoordinator,
  envelope: SaveEnvelope,
  expectedRevision: number | null,
): Promise<CommitResult> {
  const validation = validateEnvelope(envelope);
  if (!validation.ok) throw new Error(validation.error);
  return writer.withExclusiveLock(
    `neon-syndicate:${envelope.profileId}`,
    async () => {
      const key = primaryKey(envelope.profileId);
      const currentRaw = storage.getItem(key);
      let backupCreated = false;
      if (currentRaw === null) {
        if (expectedRevision !== null)
          throw new Error("Profile revision changed; reload before saving.");
      } else {
        const current = decodeSave(currentRaw);
        if (!current.ok)
          throw new Error(
            "Current save is invalid; preserve it and recover from a backup before writing.",
          );
        const currentRevision = current.value.revision;
        if (expectedRevision === null || currentRevision !== expectedRevision)
          throw new Error("Profile revision changed; reload before saving.");
        if (envelope.revision <= currentRevision)
          throw new Error("New save must advance the profile revision.");
        rotateBackups(storage, envelope.profileId, currentRaw);
        backupCreated = true;
      }

      const serialized = JSON.stringify(envelope);
      storage.setItem(key, serialized);
      const verified = storage.getItem(key);
      if (verified !== serialized)
        throw new Error("Save verification failed after writing the profile.");
      const decoded = decodeSave(verified);
      if (!decoded.ok || decoded.value.revision !== envelope.revision) {
        throw new Error("Saved profile failed read-back validation.");
      }
      return { envelope, backupCreated };
    },
  );
}

export function loadProfile(
  storage: StoragePort,
  profileId: string,
): SaveEnvelope | null {
  const raw = storage.getItem(primaryKey(profileId));
  if (raw === null) return null;
  const decoded = decodeSave(raw);
  if (!decoded.ok) throw new Error(decoded.error);
  return decoded.value;
}

export function exportProfile(envelope: SaveEnvelope): string {
  const validation = validateEnvelope(envelope);
  if (!validation.ok) throw new Error(validation.error);
  return JSON.stringify(envelope, null, 2);
}

export function prepareImport(
  raw: string,
  destinationProfileId: string,
  nowWallMs: number,
): {
  envelope: SaveEnvelope;
  preview: {
    profileName: string;
    gameMinute: number;
    gameVersion: string;
    difficulty: SaveEnvelope["difficulty"];
  };
  migrated: boolean;
} {
  const decoded = decodeSave(raw);
  if (!decoded.ok) throw new Error(decoded.error);
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(destinationProfileId))
    throw new Error("Destination profile ID is invalid.");
  if (!Number.isSafeInteger(nowWallMs) || nowWallMs < 0)
    throw new Error("Import wall clock is invalid.");
  const source = decoded.value;
  const envelope: SaveEnvelope = {
    ...source,
    profileId: destinationProfileId,
    revision: 0,
    createdAtWallMs: nowWallMs,
    updatedAtWallMs: nowWallMs,
    clock: { ...source.clock, lastCreditedWallMs: nowWallMs },
  };
  const validation = validateEnvelope(envelope);
  if (!validation.ok) throw new Error(validation.error);
  return {
    envelope,
    migrated: decoded.migrated,
    preview: {
      profileName: envelope.profileName,
      gameMinute: envelope.gameState.clockMinute,
      gameVersion: envelope.gameVersion,
      difficulty: envelope.difficulty,
    },
  };
}

export function findRecoveryBackup(
  storage: StoragePort,
  profileId: string,
): SaveEnvelope | null {
  for (let index = 0; index < BACKUP_LIMIT; index += 1) {
    const raw = storage.getItem(backupKey(profileId, index));
    if (raw === null) continue;
    const decoded = decodeSave(raw);
    if (decoded.ok) return decoded.value;
  }
  return null;
}

export async function recoverProfileFromBackup(
  storage: StoragePort,
  writer: WriterCoordinator,
  profileId: string,
  backupIndex: number,
  nowWallMs: number,
): Promise<SaveEnvelope> {
  if (
    !Number.isSafeInteger(backupIndex) ||
    backupIndex < 0 ||
    backupIndex >= BACKUP_LIMIT
  )
    throw new Error("Backup selection is invalid.");
  if (!Number.isSafeInteger(nowWallMs) || nowWallMs < 0)
    throw new Error("Recovery wall clock is invalid.");
  return writer.withExclusiveLock(`neon-syndicate:${profileId}`, async () => {
    const primary = primaryKey(profileId);
    const currentRaw = storage.getItem(primary);
    if (currentRaw === null) throw new Error("Primary profile does not exist.");
    if (decodeSave(currentRaw).ok)
      throw new Error(
        "Primary profile is valid; backup rollback requires a separate explicit policy.",
      );
    const candidateRaw = storage.getItem(backupKey(profileId, backupIndex));
    if (candidateRaw === null)
      throw new Error("Selected recovery backup does not exist.");
    const candidate = decodeSave(candidateRaw);
    if (!candidate.ok) throw new Error("Selected recovery backup is invalid.");

    let rejectedKey = `neon-syndicate:rejected:${profileId}:${nowWallMs}`;
    let suffix = 1;
    while (storage.getItem(rejectedKey) !== null) {
      rejectedKey = `neon-syndicate:rejected:${profileId}:${nowWallMs}:${suffix}`;
      suffix += 1;
    }
    storage.setItem(rejectedKey, currentRaw);
    const backupRevisions = Array.from({ length: BACKUP_LIMIT }, (_, index) => {
      const raw = storage.getItem(backupKey(profileId, index));
      return raw === null ? -1 : decodeSave(raw);
    }).map((result) =>
      result !== -1 && result.ok ? result.value.revision : -1,
    );
    const recovered: SaveEnvelope = {
      ...candidate.value,
      revision: Math.max(...backupRevisions) + 1,
      updatedAtWallMs: nowWallMs,
    };
    const validation = validateEnvelope(recovered);
    if (!validation.ok) throw new Error(validation.error);
    const serialized = JSON.stringify(recovered);
    storage.setItem(primary, serialized);
    if (storage.getItem(primary) !== serialized)
      throw new Error("Recovered save failed read-back verification.");
    return recovered;
  });
}

export function listProfiles(
  storage: StoragePort,
): Array<{ profileId: string; envelope: SaveEnvelope | null; error?: string }> {
  return listStoredProfileIds(storage).map((profileId) => {
    const raw = storage.getItem(primaryKey(profileId));
    if (raw === null) return { profileId, envelope: null };
    const decoded = decodeSave(raw);
    return decoded.ok
      ? { profileId, envelope: decoded.value }
      : { profileId, envelope: null, error: decoded.error };
  });
}

export async function deleteProfile(
  storage: StoragePort,
  writer: WriterCoordinator,
  profileId: string,
  confirmed: boolean,
): Promise<void> {
  if (!confirmed) throw new Error("Profile deletion requires confirmation.");
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(profileId))
    throw new Error("Profile ID is invalid.");
  await writer.withExclusiveLock(`neon-syndicate:${profileId}`, async () => {
    const relatedKeys = storage
      .keys()
      .filter(
        (key) =>
          key === primaryKey(profileId) ||
          key.startsWith(`${BACKUP_KEY_PREFIX}${profileId}:`) ||
          key.startsWith(`neon-syndicate:rejected:${profileId}:`),
      );
    if (!relatedKeys.includes(primaryKey(profileId)))
      throw new Error("Profile does not exist.");
    for (const key of relatedKeys) storage.removeItem(key);
  });
}

function rotateBackups(
  storage: StoragePort,
  profileId: string,
  currentRaw: string,
): void {
  for (let index = BACKUP_LIMIT - 1; index > 0; index -= 1) {
    const older = storage.getItem(backupKey(profileId, index - 1));
    if (older !== null) storage.setItem(backupKey(profileId, index), older);
  }
  storage.setItem(backupKey(profileId, 0), currentRaw);
  for (const key of storage.keys()) {
    if (key.startsWith(`${BACKUP_KEY_PREFIX}${profileId}:`)) {
      const index = Number(key.slice(key.lastIndexOf(":") + 1));
      if (Number.isInteger(index) && index >= BACKUP_LIMIT)
        storage.removeItem(key);
    }
  }
}
