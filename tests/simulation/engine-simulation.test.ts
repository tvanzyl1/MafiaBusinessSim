import { describe, expect, it } from "vitest";
import {
  advance,
  createInitialState,
  execute,
  validateState,
} from "../../src/engine";

describe("headless engine smoke simulation", () => {
  it("settles scheduled credits, personal costs and rival markets over 30 days", () => {
    const created = createInitialState({ seed: 30, startingCashCents: 10_000 });
    if (!created.ok) throw new Error(created.error.message);
    let state = created.value;
    for (let day = 1; day <= 30; day += 1) {
      const scheduled = execute(state, {
        type: "scheduleCredit",
        requestId: `daily-${day}`,
        dueMinute: day * 1_440,
        phase: 0,
        accountId: "account.player.cash",
        amountCents: 100,
      });
      if (!scheduled.ok) throw new Error(scheduled.error.message);
      const advanced = advance(scheduled.value, day * 1_440);
      if (!advanced.ok) throw new Error(advanced.error.message);
      state = advanced.value;
      expect(validateState(state).ok).toBe(true);
    }
    expect(state.clockMinute).toBe(43_200);
    expect(state.accounts["account.player.cash"]?.balanceCents).toBe(500);
    expect(state.personal.arrearsCents).toBe(138_000);
    expect(state.scheduledTasks).toHaveLength(10);
    expect(state.journal).toHaveLength(3_482);
    expect(
      state.businessState.businesses.some(
        (business) => business.status === "active",
      ),
    ).toBe(true);
    expect(
      state.journal.filter(
        (transaction) => transaction.cause === "event_resolution",
      ),
    ).toHaveLength(8);
  });
});
