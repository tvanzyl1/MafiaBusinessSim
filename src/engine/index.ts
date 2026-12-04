export { createRng, nextUint32 } from "./rng";
export { createInitialState } from "./state";
export { validateState } from "./validate";
export type * from "./types";

import { advanceTime, scheduleCredit, transfer } from "./commands";
import { validateState } from "./validate";
import type {
  GameState,
  Result,
  ScheduleCreditCommand,
  TransferCommand,
} from "./types";

export type Command = TransferCommand | ScheduleCreditCommand;

export function execute(state: GameState, command: Command): Result<GameState> {
  const current = validateState(state);
  if (!current.ok) return current;
  const result =
    command.type === "transfer"
      ? transfer(state, command)
      : scheduleCredit(state, command);
  if (!result.ok) return result;
  const valid = validateState(result.value);
  return valid.ok ? result : { ok: false, error: valid.error };
}

export function advance(
  state: GameState,
  targetMinute: number,
): Result<GameState> {
  const current = validateState(state);
  if (!current.ok) return current;
  const result = advanceTime(state, targetMinute);
  if (!result.ok) return result;
  const valid = validateState(result.value);
  return valid.ok ? result : { ok: false, error: valid.error };
}

export function canonicalState(state: GameState): string {
  return JSON.stringify(state);
}
