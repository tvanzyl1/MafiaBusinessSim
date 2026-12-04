import { createRng } from "./rng";
import { initializePersonalState } from "./personal";
import { initializeRealEstateState } from "./realEstate";
import type { GameDifficulty, GameState, Result } from "./types";

export function createInitialState(options: {
  seed: number;
  startingCashCents: number;
  playerName?: string;
  difficulty?: GameDifficulty;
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
    "account.player.arrears": {
      id: "account.player.arrears",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.rent": {
      id: "account.expense.rent",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.living": {
      id: "account.expense.living",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.asset.vehicles": {
      id: "account.asset.vehicles",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.asset.properties": {
      id: "account.asset.properties",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.asset.lease_deposits": {
      id: "account.asset.lease_deposits",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.player.property_arrears": {
      id: "account.player.property_arrears",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.property_rent": {
      id: "account.expense.property_rent",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.property_sale_loss": {
      id: "account.expense.property_sale_loss",
      currency: "USD" as const,
      balanceCents: 0,
    },
  };

  const personal = initializePersonalState({
    playerName: options.playerName ?? "Player",
    difficulty: options.difficulty ?? "standard",
    clockMinute: 0,
    rng: rng.value,
    nextId: 2,
  });
  const realEstate = initializeRealEstateState({
    clockMinute: 0,
    nextId: personal.nextId,
  });

  return {
    ok: true,
    value: {
      stateVersion: 3,
      revision: 0,
      clockMinute: 0,
      playerId,
      rng: personal.rng,
      nextId: realEstate.nextId,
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
      scheduledTasks: [
        ...personal.scheduledTasks,
        ...realEstate.scheduledTasks,
      ],
      personal: personal.personal,
      realEstate: realEstate.realEstate,
    },
  };
}
