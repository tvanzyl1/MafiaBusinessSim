import { createRng } from "./rng";
import type { GameState, Result } from "./types";

export function createInitialState(options: {
  seed: number;
  startingCashCents: number;
}): Result<GameState> {
  const { seed, startingCashCents } = options;
  if (!Number.isSafeInteger(startingCashCents) || startingCashCents < 0) {
    return {
      ok: false,
      error: {
        code: "INVALID_AMOUNT",
        message: "Starting cash must be nonnegative safe integer cents.",
      },
    };
  }

  const rng = createRng(seed);
  if (!rng.ok) return rng;

  const playerId = "person-000001";
  const accounts = {
    "account.player.cash": {
      id: "account.player.cash",
      currency: "USD" as const,
      balanceCents: startingCashCents,
    },
    "account.external.world": {
      id: "account.external.world",
      currency: "USD" as const,
      balanceCents: -startingCashCents,
    },
  };

  return {
    ok: true,
    value: {
      stateVersion: 1,
      revision: 0,
      clockMinute: 0,
      playerId,
      rng: rng.value,
      nextId: 2,
      accounts,
      journal: [
        {
          id: "journal-000001",
          minute: 0,
          cause: "opening_balance",
          requestId: "system.opening_balance",
          postings: [
            { accountId: "account.player.cash", deltaCents: startingCashCents },
            {
              accountId: "account.external.world",
              deltaCents: -startingCashCents,
            },
          ],
        },
      ],
      appliedRequestIds: ["system.opening_balance"],
      scheduledTasks: [],
    },
  };
}
