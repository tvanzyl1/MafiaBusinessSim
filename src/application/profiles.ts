import { advance, execute, type Command } from "../engine";
import type { SaveEnvelope } from "../persistence/save";
import { commitProfile, prepareImport } from "../persistence/profiles";
import type { StoragePort, WriterCoordinator } from "../persistence/storage";
import { reconcileProgress } from "./reconcile";
import type { ClockPolicy } from "./clock";

export async function reconcileAndCommit(input: {
  storage: StoragePort;
  writer: WriterCoordinator;
  envelope: SaveEnvelope;
  observedWallMs: number;
  policy?: ClockPolicy;
}): Promise<{
  envelope: SaveEnvelope;
  eligibleGameMinutes: number;
  discardedWallMs: number;
}> {
  const reconciled = reconcileProgress({
    gameState: input.envelope.gameState,
    clock: input.envelope.clock,
    observedWallMs: input.observedWallMs,
    difficulty: input.envelope.difficulty,
    ...(input.policy ? { policy: input.policy } : {}),
  });
  if (!reconciled.ok) throw new Error(reconciled.error.message);
  const next: SaveEnvelope = {
    ...input.envelope,
    clock: reconciled.value.clock,
    gameState: reconciled.value.gameState,
    revision: input.envelope.revision + 1,
    updatedAtWallMs: Math.max(
      input.envelope.updatedAtWallMs,
      input.observedWallMs,
    ),
  };
  const changed =
    next.clock.lastCreditedWallMs !== input.envelope.clock.lastCreditedWallMs ||
    next.gameState.revision !== input.envelope.gameState.revision;
  if (changed) {
    await commitProfile(
      input.storage,
      input.writer,
      next,
      input.envelope.revision,
    );
  }
  return {
    envelope: next,
    eligibleGameMinutes: reconciled.value.report.gameMinutes,
    discardedWallMs: reconciled.value.report.discardedMs,
  };
}

export async function dispatchAndCommit(input: {
  storage: StoragePort;
  writer: WriterCoordinator;
  envelope: SaveEnvelope;
  command: Command;
  observedWallMs: number;
  policy?: ClockPolicy;
}): Promise<{ envelope: SaveEnvelope; commandError?: string }> {
  const checkpoint = await reconcileAndCommit(input);
  const result = execute(checkpoint.envelope.gameState, input.command);
  if (!result.ok)
    return {
      envelope: checkpoint.envelope,
      commandError: result.error.message,
    };
  const next: SaveEnvelope = {
    ...checkpoint.envelope,
    gameState: result.value,
    revision: checkpoint.envelope.revision + 1,
    updatedAtWallMs: Math.max(
      checkpoint.envelope.updatedAtWallMs,
      input.observedWallMs,
    ),
  };
  await commitProfile(
    input.storage,
    input.writer,
    next,
    checkpoint.envelope.revision,
  );
  return { envelope: next };
}

export function prepareFreshSlotImport(
  raw: string,
  newProfileId: string,
  wallNowMs: number,
) {
  return prepareImport(raw, newProfileId, wallNowMs);
}

export function advanceCheckpoint(
  envelope: SaveEnvelope,
  targetMinute: number,
): SaveEnvelope {
  const result = advance(envelope.gameState, targetMinute);
  if (!result.ok) throw new Error(result.error.message);
  return { ...envelope, gameState: result.value };
}
