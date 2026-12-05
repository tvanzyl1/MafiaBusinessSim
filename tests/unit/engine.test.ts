import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  advance,
  canonicalState,
  createInitialState,
  createRng,
  execute,
  nextUint32,
  validateState,
} from "../../src/engine";

function initial(cash = 100_000) {
  const result = createInitialState({ seed: 1986, startingCashCents: cash });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

describe("M01 deterministic engine", () => {
  it("creates safe, balanced opening accounts and stable IDs", () => {
    const state = initial();
    expect(state.playerId).toBe("person-000001");
    expect(
      state.journal[0]?.postings.reduce(
        (sum, posting) => sum + posting.deltaCents,
        0,
      ),
    ).toBe(0);
    expect(validateState(state)).toEqual({ ok: true, value: true });
  });

  it("replays the same seed, commands and times to the same canonical state (SIM-012)", () => {
    const replay = () => {
      const created = initial();
      const scheduled = execute(created, {
        type: "scheduleCredit",
        requestId: "credit-a",
        dueMinute: 30,
        phase: 0,
        accountId: "account.player.cash",
        amountCents: 500,
      });
      if (!scheduled.ok) throw new Error(scheduled.error.message);
      const advanced = advance(scheduled.value, 30);
      if (!advanced.ok) throw new Error(advanced.error.message);
      const moved = execute(advanced.value, {
        type: "transfer",
        requestId: "move-a",
        fromAccountId: "account.player.cash",
        toAccountId: "account.external.world",
        amountCents: 25,
      });
      if (!moved.ok) throw new Error(moved.error.message);
      return canonicalState(moved.value);
    };
    expect(replay()).toBe(replay());
  });

  it("rejects invalid, unaffordable and duplicate commands atomically (SIM-003, SIM-013)", () => {
    const state = initial();
    const invalid = execute(state, {
      type: "transfer",
      requestId: "bad-amount",
      fromAccountId: "account.player.cash",
      toAccountId: "account.external.world",
      amountCents: -1,
    });
    expect(invalid).toMatchObject({
      ok: false,
      error: { code: "INVALID_AMOUNT" },
    });
    if (invalid.ok) throw new Error("Expected rejection");
    expect(invalid).not.toHaveProperty("value");
    expect(canonicalState(state)).toBe(canonicalState(initial()));

    const poor = initial(0);
    const rejected = execute(poor, {
      type: "transfer",
      requestId: "poor",
      fromAccountId: "account.player.cash",
      toAccountId: "account.external.world",
      amountCents: 1,
    });
    expect(rejected).toMatchObject({
      ok: false,
      error: { code: "INSUFFICIENT_FUNDS" },
    });
    expect(rejected.ok ? null : rejected.error.code).toBe("INSUFFICIENT_FUNDS");

    const applied = execute(state, {
      type: "transfer",
      requestId: "once",
      fromAccountId: "account.player.cash",
      toAccountId: "account.external.world",
      amountCents: 1,
    });
    if (!applied.ok) throw new Error(applied.error.message);
    const duplicate = execute(applied.value, {
      type: "transfer",
      requestId: "once",
      fromAccountId: "account.player.cash",
      toAccountId: "account.external.world",
      amountCents: 1,
    });
    expect(duplicate).toMatchObject({
      ok: false,
      error: { code: "DUPLICATE_REQUEST" },
    });
  });

  it("keeps postings balanced and transfer balances conserved across bounded valid amounts", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 99_999 }), (amountCents) => {
        const state = initial(100_000);
        const result = execute(state, {
          type: "transfer",
          requestId: "property-transfer",
          fromAccountId: "account.player.cash",
          toAccountId: "account.external.world",
          amountCents,
        });
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.value.accounts["account.player.cash"]?.balanceCents).toBe(
          100_000 - amountCents,
        );
        expect(
          result.value.accounts["account.external.world"]?.balanceCents,
        ).toBe(-100_000 + amountCents);
        expect(
          result.value.journal
            .at(-1)
            ?.postings.reduce((sum, posting) => sum + posting.deltaCents, 0),
        ).toBe(0);
        expect(validateState(result.value).ok).toBe(true);
      }),
      { seed: 1986, numRuns: 100 },
    );
  });

  it("processes due work by minute, phase, then stable task ID", () => {
    let state = initial();
    for (const [requestId, dueMinute, phase] of [
      ["late-phase", 10, 2],
      ["early-phase", 10, 1],
      ["earlier", 5, 9],
    ] as const) {
      const result = execute(state, {
        type: "scheduleCredit",
        requestId,
        dueMinute,
        phase,
        accountId: "account.player.cash",
        amountCents: 1,
      });
      if (!result.ok) throw new Error(result.error.message);
      state = result.value;
    }
    const result = advance(state, 10);
    if (!result.ok) throw new Error(result.error.message);
    const expectedRequestIds = state.scheduledTasks
      .filter((task) => task.kind === "credit" && task.dueMinute <= 10)
      .sort(
        (a, b) =>
          a.dueMinute - b.dueMinute ||
          a.phase - b.phase ||
          (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
      )
      .map((task) => task.id);
    expect(
      result.value.journal.slice(3).map((transaction) => transaction.minute),
    ).toEqual([5, 10, 10]);
    expect(
      result.value.journal.slice(3).map((transaction) => transaction.requestId),
    ).toEqual(expectedRequestIds);
    expect(result.value.scheduledTasks).toHaveLength(10);
    expect(
      result.value.scheduledTasks.every((task) => task.dueMinute > 10),
    ).toBe(true);
  });

  it("leaves state unchanged when scheduled settlement overflows (SIM-013, SIM-021)", () => {
    const state = initial(Number.MAX_SAFE_INTEGER);
    const scheduled = execute(state, {
      type: "scheduleCredit",
      requestId: "overflow",
      dueMinute: 1,
      phase: 0,
      accountId: "account.player.cash",
      amountCents: 1,
    });
    if (!scheduled.ok) throw new Error(scheduled.error.message);
    const before = canonicalState(scheduled.value);
    const result = advance(scheduled.value, 1);
    expect(result).toMatchObject({ ok: false, error: { code: "OVERFLOW" } });
    expect(canonicalState(scheduled.value)).toBe(before);
  });

  it("uses a versioned, reproducible xorshift32 stream", () => {
    const rng = createRng(42);
    expect(rng.ok).toBe(true);
    if (!rng.ok) return;
    const first = nextUint32(rng.value);
    expect(first).toEqual(nextUint32(rng.value));
    expect(first.rng).toMatchObject({ algorithm: "xorshift32", version: 1 });
    expect(first.value).toBeGreaterThanOrEqual(0);
    expect(first.value).toBeLessThanOrEqual(0xffff_ffff);
  });
});
