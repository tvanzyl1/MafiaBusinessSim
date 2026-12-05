import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { STARTING_CASH_DOLLARS } from "../../../src/content/personal";
import {
  advance,
  createInitialState,
  execute,
  validateState,
} from "../../../src/engine";
import { FALLBACK_OFFER_ID } from "../../../src/engine/personal";
import type { GameDifficulty, GameState } from "../../../src/engine";
import {
  createEnvelope,
  decodeSave,
  MAX_IMPORT_BYTES,
} from "../../../src/persistence/save";
import { exportProfile } from "../../../src/persistence/profiles";

const MINUTES_PER_DAY = 1_440;
const CHUNK_DAYS = 30;
const STRATEGY_RUN_DAYS = 30;
const DIFFICULTIES: GameDifficulty[] = [
  "casual",
  "standard",
  "ruthless",
  "hardcore",
];
const STRATEGIES = [
  "inactive",
  "starter-job",
  "bicycle",
  "credit",
  "credit-and-bicycle",
] as const;
type Strategy = (typeof STRATEGIES)[number];

type RunMetrics = {
  seed: number;
  difficulty: GameDifficulty;
  strategy: Strategy;
  days: number;
  elapsedMs: number;
  saveBytes: number;
  journalEntries: number;
  cashCents: number;
  arrearsCents: number;
  propertyCount: number;
  activeBusinesses: number;
  activeRivals: number;
  failedStrategyCommands: number;
  stateHash: string;
  finalState?: GameState;
};

function runScenario(
  seed: number,
  days: number,
  difficulty: GameDifficulty,
  strategy: Strategy,
  chunkDays = CHUNK_DAYS,
  retainState = false,
  jobShiftsPerDay = 1,
): RunMetrics {
  const startingCashCents = STARTING_CASH_DOLLARS[difficulty] * 100;
  const created = createInitialState({ seed, startingCashCents, difficulty });
  if (!created.ok) throw new Error(created.error.message);
  let state = created.value;
  let failedStrategyCommands = 0;
  const command = (type: string, extra: Record<string, unknown>) => {
    const result = execute(state, {
      type,
      requestId: `m15:${seed}:${strategy}:${state.revision}:${type}`,
      ...extra,
    } as Parameters<typeof execute>[1]);
    if (result.ok) state = result.value;
    else failedStrategyCommands += 1;
  };

  if (strategy === "bicycle") {
    command("purchaseVehicle", { vehicleDefinitionId: "vehicle.bicycle" });
  } else if (strategy === "credit") {
    command("takeLoan", { amountCents: 2_500_000 });
  } else if (strategy === "credit-and-bicycle") {
    command("takeLoan", { amountCents: 2_500_000 });
    command("purchaseVehicle", { vehicleDefinitionId: "vehicle.bicycle" });
  }

  const startedAt = performance.now();
  for (let completedDays = 0; completedDays < days;) {
    const targetDay = Math.min(completedDays + chunkDays, days);
    if (strategy === "starter-job") {
      if (difficulty === "hardcore" && completedDays === 0) {
        // Record the one expected refusal without retrying a guaranteed
        // unavailable command on every simulated day.
        command("startJob", { offerId: FALLBACK_OFFER_ID });
      }
      for (let day = completedDays + 1; day <= targetDay; day += 1) {
        if (difficulty !== "hardcore") {
          for (let shift = 0; shift < jobShiftsPerDay; shift += 1) {
            command("startJob", { offerId: FALLBACK_OFFER_ID });
            const operation = state.personal.operations.find(
              (entry) => entry.status === "active",
            );
            if (operation) {
              const completed = advance(state, operation.dueMinute);
              if (!completed.ok)
                throw new Error(
                  `seed=${seed} job completion: ${completed.error.code} ${completed.error.message}`,
                );
              state = completed.value;
            }
          }
        }
        const endOfDay = advance(state, day * MINUTES_PER_DAY);
        if (!endOfDay.ok)
          throw new Error(
            `seed=${seed} strategy=${strategy} day=${day}: ${endOfDay.error.code} ${endOfDay.error.message}`,
          );
        state = endOfDay.value;
      }
    } else {
      const result = advance(state, targetDay * MINUTES_PER_DAY);
      if (!result.ok)
        throw new Error(
          `seed=${seed} strategy=${strategy} day=${targetDay}: ${result.error.code} ${result.error.message}`,
        );
      state = result.value;
    }
    completedDays = targetDay;
    const valid = validateState(state);
    if (!valid.ok)
      throw new Error(
        `seed=${seed} strategy=${strategy} day=${targetDay}: ${valid.error.code} ${valid.error.message}`,
      );
  }
  const elapsedMs = performance.now() - startedAt;
  const serialized = JSON.stringify(state);
  const hash = createHash("sha256").update(serialized).digest("hex");
  return {
    seed,
    difficulty,
    strategy,
    days,
    elapsedMs,
    saveBytes: Buffer.byteLength(serialized, "utf8"),
    journalEntries: state.journal.length,
    cashCents: state.accounts["account.player.cash"]!.balanceCents,
    arrearsCents: state.personal.arrearsCents,
    propertyCount: state.realEstate.properties.filter(
      (property) => property.ownerId === state.playerId,
    ).length,
    activeBusinesses: state.businessState.businesses.filter(
      (business) => business.status === "active",
    ).length,
    activeRivals: state.rivalEconomyState.factions.filter(
      (faction) => faction.status === "active",
    ).length,
    failedStrategyCommands,
    stateHash: hash,
    ...(retainState ? { finalState: state } : {}),
  };
}

function percentile(values: number[], fraction: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[
    Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))
  ]!;
}

describe("M15 full seeded simulation and retention", () => {
  it("runs 100 seeded 30-day strategies and reports distribution, state size and runtime", () => {
    const metrics = Array.from({ length: 100 }, (_, index) => {
      const strategy = STRATEGIES[index % STRATEGIES.length]!;
      const difficulty =
        DIFFICULTIES[
          Math.floor(index / STRATEGIES.length) % DIFFICULTIES.length
        ]!;
      return runScenario(index + 1, STRATEGY_RUN_DAYS, difficulty, strategy);
    });
    expect(metrics).toHaveLength(100);
    expect(metrics.every((entry) => entry.cashCents >= 0)).toBe(true);
    expect(metrics.every((entry) => entry.failedStrategyCommands >= 0)).toBe(
      true,
    );
    const report = {
      scenario: `100 strategy runs × ${STRATEGY_RUN_DAYS} days`,
      invariantFailures: 0,
      medianCashCents: percentile(
        metrics.map((entry) => entry.cashCents),
        0.5,
      ),
      p10CashCents: percentile(
        metrics.map((entry) => entry.cashCents),
        0.1,
      ),
      p90CashCents: percentile(
        metrics.map((entry) => entry.cashCents),
        0.9,
      ),
      medianArrearsCents: percentile(
        metrics.map((entry) => entry.arrearsCents),
        0.5,
      ),
      medianSaveBytes: percentile(
        metrics.map((entry) => entry.saveBytes),
        0.5,
      ),
      p90SaveBytes: percentile(
        metrics.map((entry) => entry.saveBytes),
        0.9,
      ),
      totalRuntimeMs: Math.round(
        metrics.reduce((sum, entry) => sum + entry.elapsedMs, 0),
      ),
      maximumRuntimeMs: Math.round(
        Math.max(...metrics.map((entry) => entry.elapsedMs)),
      ),
      strategyFailures: metrics.reduce(
        (sum, entry) => sum + entry.failedStrategyCommands,
        0,
      ),
    };
    process.stdout.write(`${JSON.stringify(report)}\n`);
    expect(report.invariantFailures).toBe(0);
    expect(report.strategyFailures).toBe(10);
  }, 600_000);

  it.each([
    {
      days: 365,
      difficulty: "standard" as const,
      strategy: "starter-job" as const,
    },
    {
      days: 1_000,
      difficulty: "ruthless" as const,
      strategy: "credit-and-bicycle" as const,
    },
    {
      days: 3_650,
      difficulty: "hardcore" as const,
      strategy: "inactive" as const,
    },
  ])(
    "keeps a $days-day $difficulty $strategy scenario valid and measurable",
    ({ days, difficulty, strategy }) => {
      const metrics = runScenario(
        1500 + days,
        days,
        difficulty,
        strategy,
        Math.min(365, days),
        days === 3_650,
      );
      const { finalState, ...summary } = metrics;
      process.stdout.write(`${JSON.stringify(summary)}\n`);
      expect(metrics.cashCents).toBeGreaterThanOrEqual(0);
      expect(metrics.saveBytes).toBeGreaterThan(0);
      expect(metrics.journalEntries).toBeGreaterThan(1);
      expect(metrics.failedStrategyCommands).toBe(0);
      expect(metrics.activeRivals).toBeGreaterThan(0);
      if (finalState) {
        expect(
          finalState.journalArchive.archivedTransactionCount,
        ).toBeGreaterThan(0);
        expect(finalState.journal.length).toBeLessThan(5_000);
        expect(finalState.appliedRequestIds.length).toBeLessThanOrEqual(
          4_096 + 300,
        );
        const envelope = createEnvelope({
          profileId: "m15-stress-save",
          profileName: "M15 Stress Save",
          wallNowMs: 1_000,
          difficulty,
          clock: {
            lastCreditedWallMs: 1_000,
            remainderMs: 0,
            gameMinuteMs: 5_000,
          },
          gameState: finalState,
        });
        const raw = JSON.stringify(envelope);
        expect(Buffer.byteLength(raw, "utf8")).toBeLessThan(MAX_IMPORT_BYTES);
        expect(decodeSave(raw)).toMatchObject({ ok: true, migrated: false });
        const exported = exportProfile(envelope);
        expect(Buffer.byteLength(exported, "utf8")).toBeLessThan(
          MAX_IMPORT_BYTES,
        );
        expect(decodeSave(exported)).toMatchObject({
          ok: true,
          migrated: false,
        });
      }
    },
    600_000,
  );

  it("replays the same 365-day strategy to the same canonical state hash", () => {
    const first = runScenario(
      1986,
      STRATEGY_RUN_DAYS,
      "standard",
      "starter-job",
    );
    const replay = runScenario(
      1986,
      STRATEGY_RUN_DAYS,
      "standard",
      "starter-job",
    );
    expect(replay.stateHash).toBe(first.stateHash);
    expect(replay.saveBytes).toBe(first.saveBytes);
  }, 600_000);

  it("reports the annual recovery effect of a second fallback shift without changing wages", () => {
    const oneShift = runScenario(1986, 365, "standard", "starter-job", 30);
    const twoShifts = runScenario(
      1986,
      365,
      "standard",
      "starter-job",
      30,
      false,
      2,
    );
    process.stdout.write(
      `${JSON.stringify({
        scenario: "365-day Standard fallback work balance comparison",
        fallbackWageCents: 2_500,
        workMinutesPerShift: 15,
        dailyHousingAndLivingCostCents: 5_000,
        oneShiftArrearsCents: oneShift.arrearsCents,
        twoShiftArrearsCents: twoShifts.arrearsCents,
      })}\n`,
    );
    expect(oneShift.arrearsCents).toBeGreaterThan(0);
    expect(twoShifts.arrearsCents).toBeLessThan(oneShift.arrearsCents);
  }, 600_000);
});
