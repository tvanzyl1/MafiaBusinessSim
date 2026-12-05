import { describe, expect, it } from "vitest";
import {
  dispatchAndCommit,
  reconcileAndCommit,
} from "../../src/application/profiles";
import { advance, createInitialState, execute } from "../../src/engine";
import { createEnvelope } from "../../src/persistence/save";
import { commitProfile, loadProfile } from "../../src/persistence/profiles";
import type {
  StoragePort,
  WriterCoordinator,
} from "../../src/persistence/storage";

class TestStorage implements StoragePort {
  private readonly data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  keys() {
    return [...this.data.keys()];
  }
}

const writer: WriterCoordinator = {
  withExclusiveLock: async (_name, action) => action(),
};

function createSave() {
  const created = createInitialState({ seed: 19, startingCashCents: 100 });
  if (!created.ok) throw new Error(created.error.message);
  return createEnvelope({
    profileId: "app-test",
    profileName: "Clock test",
    wallNowMs: 10_000,
    difficulty: "standard",
    clock: { lastCreditedWallMs: 10_000, remainderMs: 0, gameMinuteMs: 5_000 },
    gameState: created.value,
  });
}

describe("application clock and command persistence", () => {
  it("commits fractional clock checkpoints without changing simulation revision", async () => {
    const storage = new TestStorage();
    const original = createSave();
    await commitProfile(storage, writer, original, null);
    const saved = await reconcileAndCommit({
      storage,
      writer,
      envelope: original,
      observedWallMs: 11_000,
    });
    expect(saved.envelope.revision).toBe(1);
    expect(saved.envelope.gameState.revision).toBe(0);
    expect(saved.envelope.clock.remainderMs).toBe(1_000);
    expect(loadProfile(storage, "app-test")?.clock.remainderMs).toBe(1_000);
  });

  it("saves elapsed world time before returning a rejected command", async () => {
    const storage = new TestStorage();
    const original = createSave();
    await commitProfile(storage, writer, original, null);
    const result = await dispatchAndCommit({
      storage,
      writer,
      envelope: original,
      observedWallMs: 15_000,
      command: {
        type: "transfer",
        requestId: "too-much",
        fromAccountId: "account.player.cash",
        toAccountId: "account.external.world",
        amountCents: 101,
      },
    });
    expect(result.commandError).toMatch(/exceeds/i);
    expect(result.envelope.gameState.clockMinute).toBe(1);
    expect(result.envelope.gameState.journal).toHaveLength(3);
    expect(loadProfile(storage, "app-test")?.gameState.clockMinute).toBe(1);
  });

  it("does not settle a due scheduled effect twice after save and reload", async () => {
    const storage = new TestStorage();
    const created = createInitialState({ seed: 20, startingCashCents: 1_000 });
    if (!created.ok) throw new Error(created.error.message);
    const scheduled = execute(created.value, {
      type: "scheduleCredit",
      requestId: "once-only",
      dueMinute: 10,
      phase: 0,
      accountId: "account.player.cash",
      amountCents: 50,
    });
    if (!scheduled.ok) throw new Error(scheduled.error.message);
    const settled = advance(scheduled.value, 10);
    if (!settled.ok) throw new Error(settled.error.message);
    const save = createEnvelope({
      profileId: "settlement",
      profileName: "Settlement",
      wallNowMs: 10_000,
      difficulty: "standard",
      clock: {
        lastCreditedWallMs: 10_000,
        remainderMs: 0,
        gameMinuteMs: 5_000,
      },
      gameState: settled.value,
    });
    await commitProfile(storage, writer, save, null);
    const reloaded = loadProfile(storage, "settlement");
    if (!reloaded) throw new Error("Saved profile was not found.");
    const repeated = advance(reloaded.gameState, 10);
    if (!repeated.ok) throw new Error(repeated.error.message);
    expect(
      reloaded.gameState.accounts["account.player.cash"]?.balanceCents,
    ).toBe(1_050);
    expect(repeated.value.accounts["account.player.cash"]?.balanceCents).toBe(
      1_050,
    );
    expect(reloaded.gameState.scheduledTasks).toHaveLength(10);
  });
});
