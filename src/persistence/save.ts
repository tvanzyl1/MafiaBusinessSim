import type { Difficulty, ClockState } from "../application/clock";
import { validateState } from "../engine";
import type { GameState } from "../engine";
import { initializePersonalState } from "../engine/personal";
import { initializeRealEstateState } from "../engine/realEstate";

export const SAVE_FORMAT = "neon-syndicate-save";
export const CURRENT_SCHEMA_VERSION = 3;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export type SaveEnvelope = {
  format: typeof SAVE_FORMAT;
  schemaVersion: 3;
  contentVersion: string;
  gameVersion: string;
  buildId: string;
  profileId: string;
  profileName: string;
  createdAtWallMs: number;
  updatedAtWallMs: number;
  revision: number;
  difficulty: Difficulty;
  clock: ClockState;
  gameState: GameState;
};

export type DecodeResult =
  | { ok: true; value: SaveEnvelope; migrated: boolean }
  | { ok: false; error: string };

export function createEnvelope(input: {
  profileId: string;
  profileName: string;
  wallNowMs: number;
  difficulty: Difficulty;
  clock: ClockState;
  gameState: GameState;
  contentVersion?: string;
}): SaveEnvelope {
  const envelope: SaveEnvelope = {
    format: SAVE_FORMAT,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    contentVersion: input.contentVersion ?? "3",
    gameVersion: __APP_VERSION__,
    buildId: __BUILD_ID__,
    profileId: input.profileId,
    profileName: input.profileName,
    createdAtWallMs: input.wallNowMs,
    updatedAtWallMs: input.wallNowMs,
    revision: input.gameState.revision,
    difficulty: input.difficulty,
    clock: { ...input.clock },
    gameState: input.gameState,
  };
  const validation = validateEnvelope(envelope);
  if (!validation.ok) throw new TypeError(validation.error);
  return envelope;
}

export function decodeSave(
  raw: string,
  maxBytes = MAX_IMPORT_BYTES,
): DecodeResult {
  if (new TextEncoder().encode(raw).byteLength > maxBytes) {
    return {
      ok: false,
      error: "Save exceeds the configured import size limit.",
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return { ok: false, error: "Save is not valid JSON." };
  }
  if (!isRecord(parsed) || containsDangerousKeys(parsed)) {
    return { ok: false, error: "Save must be a safe JSON object." };
  }
  const migrated = migrateEnvelope(parsed);
  if (!migrated.ok) return migrated;
  const validation = validateEnvelope(migrated.value);
  return validation.ok
    ? { ok: true, value: migrated.value, migrated: migrated.migrated }
    : { ok: false, error: validation.error };
}

export function validateEnvelope(
  value: unknown,
): { ok: true } | { ok: false; error: string } {
  if (!isRecord(value)) return invalid("Save envelope must be an object.");
  if (value.format !== SAVE_FORMAT)
    return invalid("Save format is not recognized.");
  if (value.schemaVersion !== CURRENT_SCHEMA_VERSION)
    return invalid("Save schema is not supported.");
  if (
    typeof value.profileId !== "string" ||
    !/^[a-zA-Z0-9_-]{1,80}$/.test(value.profileId)
  )
    return invalid("Profile ID is invalid.");
  if (
    typeof value.profileName !== "string" ||
    value.profileName.trim().length < 1 ||
    value.profileName.length > 80
  )
    return invalid("Profile name is invalid.");
  if (
    typeof value.gameVersion !== "string" ||
    typeof value.buildId !== "string" ||
    typeof value.contentVersion !== "string"
  )
    return invalid("Save version metadata is invalid.");
  if (
    !isSafeTime(value.createdAtWallMs) ||
    !isSafeTime(value.updatedAtWallMs) ||
    value.updatedAtWallMs < value.createdAtWallMs
  )
    return invalid("Save timestamps are invalid.");
  if (
    typeof value.revision !== "number" ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 0
  )
    return invalid("Save revision is invalid.");
  if (!isDifficulty(value.difficulty))
    return invalid("Save difficulty is invalid.");
  const clockValue = isRecord(value.clock) ? value.clock : null;
  if (
    !clockValue ||
    !isSafeTime(clockValue.lastCreditedWallMs) ||
    typeof clockValue.gameMinuteMs !== "number" ||
    !Number.isSafeInteger(clockValue.gameMinuteMs) ||
    clockValue.gameMinuteMs <= 0 ||
    typeof clockValue.remainderMs !== "number" ||
    !Number.isSafeInteger(clockValue.remainderMs) ||
    clockValue.remainderMs < 0 ||
    clockValue.remainderMs >= clockValue.gameMinuteMs
  )
    return invalid("Save clock is invalid.");
  if (!isRecord(value.gameState)) return invalid("Game state is missing.");
  const gameStateValidation = validateState(
    value.gameState as unknown as GameState,
  );
  if (!gameStateValidation.ok)
    return invalid(
      `Game state is invalid: ${gameStateValidation.error.message}`,
    );
  return { ok: true };
}

function migrateEnvelope(record: Record<string, unknown>): DecodeResult {
  if (record.schemaVersion === CURRENT_SCHEMA_VERSION)
    return {
      ok: true,
      value: record as unknown as SaveEnvelope,
      migrated: false,
    };
  if (record.schemaVersion === 0 && record.format === SAVE_FORMAT) {
    const migrated: Record<string, unknown> = {
      ...record,
      schemaVersion: 1,
      revision:
        Number.isSafeInteger(record.revision) && Number(record.revision) >= 0
          ? record.revision
          : 0,
      contentVersion:
        typeof record.contentVersion === "string" ? record.contentVersion : "1",
      buildId: typeof record.buildId === "string" ? record.buildId : "pre-m00",
    };
    return migrateLegacyToV3(migrated);
  }
  if (record.schemaVersion === 1 && record.format === SAVE_FORMAT)
    return migrateLegacyToV3(record);
  if (record.schemaVersion === 2 && record.format === SAVE_FORMAT)
    return migrateV2ToV3(record);
  return {
    ok: false,
    error: "Save schema is newer or has no supported migration.",
  };
}

function migrateLegacyToV3(record: Record<string, unknown>): DecodeResult {
  const personal = migrateV1ToV2(record);
  if (!personal.ok) return personal;
  return migrateV2ToV3(personal.value as unknown as Record<string, unknown>);
}

function migrateV1ToV2(record: Record<string, unknown>): DecodeResult {
  if (!isRecord(record.gameState))
    return { ok: false, error: "Save game state is missing." };
  const legacy = record.gameState;
  if (legacy.stateVersion !== 1 && legacy.stateVersion !== 2)
    return { ok: false, error: "Game state has no supported migration." };
  if (!isRecord(legacy.accounts) || !isRecord(legacy.rng))
    return { ok: false, error: "Legacy game accounts or RNG are invalid." };

  const accounts = { ...legacy.accounts };
  for (const [id, balanceCents] of [
    ["account.player.arrears", 0],
    ["account.expense.rent", 0],
    ["account.expense.living", 0],
    ["account.asset.vehicles", 0],
  ] as const) {
    if (!(id in accounts)) accounts[id] = { id, currency: "USD", balanceCents };
  }

  let personal = legacy.personal;
  let rng = legacy.rng;
  let nextId = legacy.nextId;
  let scheduledTasks = legacy.scheduledTasks;
  if (!personal) {
    if (
      typeof legacy.clockMinute !== "number" ||
      !Number.isSafeInteger(legacy.clockMinute) ||
      typeof legacy.playerId !== "string" ||
      typeof record.profileName !== "string" ||
      typeof nextId !== "number" ||
      !Number.isSafeInteger(nextId) ||
      !Array.isArray(scheduledTasks)
    )
      return {
        ok: false,
        error: "Legacy game state cannot initialize personal systems.",
      };
    const initialized = initializePersonalState({
      playerName: record.profileName,
      difficulty: isDifficulty(record.difficulty)
        ? record.difficulty
        : "standard",
      clockMinute: legacy.clockMinute,
      rng: rng as GameState["rng"],
      nextId,
    });
    personal = initialized.personal;
    rng = initialized.rng;
    nextId = initialized.nextId;
    scheduledTasks = [
      ...(scheduledTasks as unknown[]),
      ...initialized.scheduledTasks,
    ];
  }

  const gameState = {
    ...legacy,
    stateVersion: 2,
    accounts,
    rng,
    nextId,
    scheduledTasks,
    personal,
  };
  const migrated: Record<string, unknown> = {
    ...record,
    schemaVersion: 2,
    contentVersion: "2",
    gameState,
  };
  return {
    ok: true,
    value: migrated as unknown as SaveEnvelope,
    migrated: true,
  };
}

function migrateV2ToV3(record: Record<string, unknown>): DecodeResult {
  if (!isRecord(record.gameState))
    return { ok: false, error: "Save game state is missing." };
  const legacy = record.gameState;
  if (
    legacy.stateVersion !== 2 ||
    !isRecord(legacy.accounts) ||
    !Array.isArray(legacy.scheduledTasks) ||
    typeof legacy.clockMinute !== "number" ||
    !Number.isSafeInteger(legacy.clockMinute) ||
    typeof legacy.nextId !== "number" ||
    !Number.isSafeInteger(legacy.nextId)
  )
    return { ok: false, error: "M02/M04 game state cannot migrate to M05." };

  const accounts = { ...legacy.accounts };
  for (const id of [
    "account.asset.properties",
    "account.asset.lease_deposits",
    "account.player.property_arrears",
    "account.expense.property_rent",
    "account.expense.property_sale_loss",
  ]) {
    if (!(id in accounts))
      accounts[id] = { id, currency: "USD", balanceCents: 0 };
  }
  let initialized: ReturnType<typeof initializeRealEstateState>;
  try {
    initialized = initializeRealEstateState({
      clockMinute: legacy.clockMinute,
      nextId: legacy.nextId,
    });
  } catch {
    return {
      ok: false,
      error: "Legacy game clock cannot initialize city leases.",
    };
  }
  const gameState = {
    ...legacy,
    stateVersion: 3,
    accounts,
    nextId: initialized.nextId,
    scheduledTasks: [
      ...(legacy.scheduledTasks as unknown[]),
      ...initialized.scheduledTasks,
    ],
    realEstate: initialized.realEstate,
  };
  return {
    ok: true,
    value: {
      ...record,
      schemaVersion: 3,
      contentVersion: "3",
      gameState,
    } as unknown as SaveEnvelope,
    migrated: true,
  };
}

function containsDangerousKeys(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsDangerousKeys);
  if (!isRecord(value)) return false;
  return Object.entries(value).some(
    ([key, child]) =>
      ["__proto__", "prototype", "constructor"].includes(key) ||
      containsDangerousKeys(child),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSafeTime(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isDifficulty(value: unknown): value is Difficulty {
  return (
    value === "casual" ||
    value === "standard" ||
    value === "ruthless" ||
    value === "hardcore"
  );
}

function invalid(error: string): { ok: false; error: string } {
  return { ok: false, error };
}
