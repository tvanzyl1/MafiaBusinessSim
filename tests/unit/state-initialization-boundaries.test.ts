import { describe, expect, it } from "vitest";
import { advance, createInitialState, execute } from "../../src/engine";

describe("M16 state initialization and entry validation", () => {
  it("rejects unsafe opening money and invalid RNG seeds", () => {
    expect(
      createInitialState({ seed: 1, startingCashCents: -1 }),
    ).toMatchObject({
      ok: false,
      error: { code: "INVALID_AMOUNT" },
    });
    expect(
      createInitialState({ seed: 1, startingCashCents: Number.NaN }),
    ).toMatchObject({
      ok: false,
      error: { code: "INVALID_AMOUNT" },
    });
    expect(
      createInitialState({ seed: -1, startingCashCents: 0 }),
    ).toMatchObject({
      ok: false,
      error: { code: "INVALID_SEED" },
    });
  });

  it("rejects invalid states before dispatch or clock advancement", () => {
    const result = createInitialState({ seed: 1, startingCashCents: 100 });
    if (!result.ok) throw new Error(result.error.message);
    const invalid = structuredClone(result.value);
    invalid.stateVersion = 12;
    expect(
      execute(invalid, {
        type: "transfer",
        requestId: "invalid-state-transfer",
        fromAccountId: "account.player.cash",
        toAccountId: "account.external.world",
        amountCents: 1,
      }),
    ).toMatchObject({ ok: false, error: { code: "INVALID_TIME" } });
    expect(advance(invalid, 1)).toMatchObject({
      ok: false,
      error: { code: "INVALID_TIME" },
    });
    const valid = result.value;
    expect(advance(valid, -1)).toMatchObject({
      ok: false,
      error: { code: "INVALID_TIME" },
    });
    expect(
      execute(valid, {
        type: "transfer",
        requestId: "insufficient-entry-transfer",
        fromAccountId: "account.player.cash",
        toAccountId: "account.external.world",
        amountCents: 101,
      }),
    ).toMatchObject({ ok: false, error: { code: "INSUFFICIENT_FUNDS" } });
  });
});
