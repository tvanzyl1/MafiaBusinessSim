import { describe, expect, it } from "vitest";
import {
  DEFAULT_CLOCK_POLICY,
  isCheckpointDue,
  reconcileClock,
  type ClockState,
} from "../../src/application/clock";
import { reconcileProgress } from "../../src/application/reconcile";
import { createInitialState } from "../../src/engine";

const clock = (overrides: Partial<ClockState> = {}): ClockState => ({
  lastCreditedWallMs: 1_000_000,
  remainderMs: 0,
  gameMinuteMs: 5_000,
  ...overrides,
});

describe("wall clock reconciliation", () => {
  it("uses a bounded checkpoint interval", () => {
    expect(isCheckpointDue(10_000, 24_999)).toBe(false);
    expect(isCheckpointDue(10_000, 25_000)).toBe(true);
    expect(isCheckpointDue(25_000, 24_999)).toBe(false);
  });

  it("converts active elapsed time and retains fractional remainder", () => {
    const first = reconcileClock(clock(), 1_003_000, "standard");
    expect(first.gameMinutes).toBe(0);
    expect(first.clock.remainderMs).toBe(3_000);
    const second = reconcileClock(first.clock, 1_005_000, "standard");
    expect(second.gameMinutes).toBe(1);
    expect(second.clock.remainderMs).toBe(0);
  });

  it("treats the exact wake threshold as active and the next millisecond as a gap", () => {
    const exact = reconcileClock(clock(), 1_060_000, "standard");
    const beyond = reconcileClock(clock(), 1_060_001, "standard");
    expect(exact.isOfflineGap).toBe(false);
    expect(beyond.isOfflineGap).toBe(true);
  });

  it("caps a gap, discards excess once, and does not award it on a repeated resume", () => {
    const start = clock();
    const first = reconcileClock(
      start,
      start.lastCreditedWallMs +
        DEFAULT_CLOCK_POLICY.offlineCapsMs.standard +
        10_000,
      "standard",
    );
    expect(first.eligibleMs).toBe(DEFAULT_CLOCK_POLICY.offlineCapsMs.standard);
    expect(first.discardedMs).toBe(10_000);
    const repeated = reconcileClock(
      first.clock,
      first.clock.lastCreditedWallMs,
      "standard",
    );
    expect(repeated.gameMinutes).toBe(0);
    expect(repeated.discardedMs).toBe(0);
  });

  it("credits exactly the configured offline cap without discarding time", () => {
    const source = clock();
    const result = reconcileClock(
      source,
      source.lastCreditedWallMs + DEFAULT_CLOCK_POLICY.offlineCapsMs.standard,
      "standard",
    );
    expect(result.isOfflineGap).toBe(true);
    expect(result.eligibleMs).toBe(DEFAULT_CLOCK_POLICY.offlineCapsMs.standard);
    expect(result.discardedMs).toBe(0);
  });

  it("does not move the wall anchor backward or grant time after a clock rollback", () => {
    const source = clock({ remainderMs: 2_000 });
    const result = reconcileClock(source, 999_999, "casual");
    expect(result.clock).toEqual(source);
    expect(result.gameMinutes).toBe(0);
  });

  it("keeps elapsed time equivalence when the eligible duration is the same", () => {
    const active = reconcileClock(clock(), 1_050_000, "standard");
    const gap = reconcileClock(clock(), 1_050_000, "standard", {
      ...DEFAULT_CLOCK_POLICY,
      suspendedThresholdMs: 1_000,
    });
    expect(gap.isOfflineGap).toBe(true);
    expect(gap.gameMinutes).toBe(active.gameMinutes);
  });

  it("advances engine and clock as one result, preserving original inputs on failure", () => {
    const created = createInitialState({ seed: 8, startingCashCents: 100 });
    if (!created.ok) throw new Error(created.error.message);
    const original = created.value;
    const result = reconcileProgress({
      gameState: original,
      clock: clock(),
      observedWallMs: 1_010_000,
      difficulty: "standard",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.gameState.clockMinute).toBe(2);
      expect(result.value.clock.lastCreditedWallMs).toBe(1_010_000);
    }
    expect(original.clockMinute).toBe(0);
  });
});
