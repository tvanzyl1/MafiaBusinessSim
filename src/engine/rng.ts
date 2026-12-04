import type { DomainError, Result } from "./types";

export type RngState = { algorithm: "xorshift32"; version: 1; state: number };

export function createRng(seed: number): Result<RngState> {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffff_ffff) {
    return failure("INVALID_SEED", "Seed must be an unsigned 32-bit integer.");
  }
  return {
    ok: true,
    value: {
      algorithm: "xorshift32",
      version: 1,
      state: seed === 0 ? 0x6d2b79f5 : seed,
    },
  };
}

export function nextUint32(rng: RngState): { value: number; rng: RngState } {
  let state = rng.state >>> 0;
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  state >>>= 0;
  return {
    value: state,
    rng: { algorithm: "xorshift32", version: 1, state },
  };
}

function failure(code: DomainError["code"], message: string): Result<never> {
  return { ok: false, error: { code, message } };
}
