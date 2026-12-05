import { advance, validateState } from "../engine";
import type { GameState, Result } from "../engine";
import {
  reconcileClock,
  type ClockPolicy,
  type ClockReconciliation,
  type ClockState,
  type Difficulty,
} from "./clock";

export type ReconciledProgress = {
  gameState: GameState;
  clock: ClockState;
  report: ClockReconciliation;
};

export function reconcileProgress(input: {
  gameState: GameState;
  clock: ClockState;
  observedWallMs: number;
  difficulty: Difficulty;
  policy?: ClockPolicy;
}): Result<ReconciledProgress> {
  const current = validateState(input.gameState);
  if (!current.ok) return current;
  const report = reconcileClock(
    input.clock,
    input.observedWallMs,
    input.difficulty,
    input.policy,
  );
  const targetMinute = input.gameState.clockMinute + report.gameMinutes;
  if (!Number.isSafeInteger(targetMinute)) {
    return {
      ok: false,
      error: {
        code: "OVERFLOW",
        message: "Reconciled game time exceeds safe integer minutes.",
      },
    };
  }
  if (report.gameMinutes === 0) {
    return {
      ok: true,
      value: { gameState: input.gameState, clock: report.clock, report },
    };
  }
  const advanced = advance(input.gameState, targetMinute, {
    offline: report.isOfflineGap,
  });
  if (!advanced.ok) return advanced;
  return {
    ok: true,
    value: { gameState: advanced.value, clock: report.clock, report },
  };
}
