export type Difficulty = "casual" | "standard" | "ruthless" | "hardcore";

export type ClockState = {
  lastCreditedWallMs: number;
  remainderMs: number;
  gameMinuteMs: number;
};

export type ClockPolicy = {
  suspendedThresholdMs: number;
  offlineCapsMs: Record<Difficulty, number>;
};

export type ClockReconciliation = {
  clock: ClockState;
  elapsedMs: number;
  eligibleMs: number;
  discardedMs: number;
  gameMinutes: number;
  isOfflineGap: boolean;
};

export const DEFAULT_CLOCK_POLICY: ClockPolicy = {
  suspendedThresholdMs: 60_000,
  offlineCapsMs: {
    casual: 24 * 60 * 60 * 1_000,
    standard: 12 * 60 * 60 * 1_000,
    ruthless: 24 * 60 * 60 * 1_000,
    hardcore: 48 * 60 * 60 * 1_000,
  },
};

export const CLOCK_CHECKPOINT_INTERVAL_MS = 15_000;

export function isCheckpointDue(
  lastCheckpointWallMs: number,
  observedWallMs: number,
): boolean {
  return (
    Number.isSafeInteger(lastCheckpointWallMs) &&
    Number.isSafeInteger(observedWallMs) &&
    observedWallMs >= lastCheckpointWallMs + CLOCK_CHECKPOINT_INTERVAL_MS
  );
}

export function reconcileClock(
  clock: ClockState,
  observedWallMs: number,
  difficulty: Difficulty,
  policy: ClockPolicy = DEFAULT_CLOCK_POLICY,
): ClockReconciliation {
  assertClockInputs(clock, observedWallMs, difficulty, policy);
  if (observedWallMs < clock.lastCreditedWallMs) {
    return {
      clock: { ...clock },
      elapsedMs: 0,
      eligibleMs: 0,
      discardedMs: 0,
      gameMinutes: 0,
      isOfflineGap: false,
    };
  }

  const elapsedMs = observedWallMs - clock.lastCreditedWallMs;
  const isOfflineGap = elapsedMs > policy.suspendedThresholdMs;
  const capMs = policy.offlineCapsMs[difficulty];
  const eligibleMs = isOfflineGap ? Math.min(elapsedMs, capMs) : elapsedMs;
  const discardedMs = elapsedMs - eligibleMs;
  const accumulatedMs = eligibleMs + clock.remainderMs;
  if (!Number.isSafeInteger(accumulatedMs))
    throw new RangeError("Elapsed time exceeds safe clock bounds.");
  const gameMinutes = Math.floor(accumulatedMs / clock.gameMinuteMs);
  const remainderMs = accumulatedMs % clock.gameMinuteMs;

  return {
    clock: {
      lastCreditedWallMs: observedWallMs,
      remainderMs,
      gameMinuteMs: clock.gameMinuteMs,
    },
    elapsedMs,
    eligibleMs,
    discardedMs,
    gameMinutes,
    isOfflineGap,
  };
}

function assertClockInputs(
  clock: ClockState,
  observedWallMs: number,
  difficulty: Difficulty,
  policy: ClockPolicy,
): void {
  if (
    !Number.isSafeInteger(clock.lastCreditedWallMs) ||
    clock.lastCreditedWallMs < 0 ||
    !Number.isSafeInteger(clock.remainderMs) ||
    clock.remainderMs < 0 ||
    !Number.isSafeInteger(clock.gameMinuteMs) ||
    clock.gameMinuteMs <= 0 ||
    !Number.isSafeInteger(observedWallMs) ||
    observedWallMs < 0 ||
    !Number.isSafeInteger(policy.suspendedThresholdMs) ||
    policy.suspendedThresholdMs < 0 ||
    !Number.isSafeInteger(policy.offlineCapsMs[difficulty]) ||
    policy.offlineCapsMs[difficulty] < 0 ||
    clock.remainderMs >= clock.gameMinuteMs
  ) {
    throw new RangeError(
      "Invalid wall clock, remainder, difficulty, or clock policy.",
    );
  }
}
