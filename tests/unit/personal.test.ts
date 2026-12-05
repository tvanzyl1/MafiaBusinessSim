import { describe, expect, it } from "vitest";
import { validatePersonalContent } from "../../src/content/personal";
import {
  advance,
  canonicalState,
  createInitialState,
  execute,
  validateState,
  type GameState,
} from "../../src/engine";
import { FALLBACK_OFFER_ID } from "../../src/engine/personal";

function initial(
  input: {
    seed?: number;
    cash?: number;
    difficulty?: "casual" | "standard" | "ruthless" | "hardcore";
  } = {},
): GameState {
  const result = createInitialState({
    seed: input.seed ?? 1986,
    startingCashCents: input.cash ?? 25_000,
    difficulty: input.difficulty ?? "standard",
    playerName: "Mia Chen",
  });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

describe("M04 personal economy and progression", () => {
  it("validates personal content and creates reproducible offers and a starter contact", () => {
    expect(validatePersonalContent()).toEqual([]);
    const first = initial();
    const replay = initial();
    expect(first.personal.offers).toEqual(replay.personal.offers);
    expect(first.personal.offers).toHaveLength(3);
    expect(first.personal.contacts.map((contact) => contact.id)).toEqual([
      "contact.eddie-mechanic",
    ]);
    expect(first.personal.playerName).toBe("Mia Chen");
    expect(validateState(first)).toEqual({ ok: true, value: true });
  });

  it("starts one timed fallback job and settles its ledger payment exactly once after reload", () => {
    const state = initial();
    const started = execute(state, {
      type: "startJob",
      requestId: "start-fallback",
      offerId: FALLBACK_OFFER_ID,
    });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const operation = started.value.personal.operations[0]!;
    expect(operation.dueMinute - operation.startedMinute).toBe(15);

    const completed = advance(started.value, operation.dueMinute);
    expect(completed.ok).toBe(true);
    if (!completed.ok) return;
    expect(completed.value.accounts["account.player.cash"]?.balanceCents).toBe(
      27_500,
    );
    expect(completed.value.journal.at(-1)).toMatchObject({
      cause: "job_payment",
      minute: operation.dueMinute,
      requestId: `settlement:${operation.operationId}`,
    });
    expect(completed.value.personal.operations[0]).toMatchObject({
      status: "completed",
      settlementId: `settlement:${operation.operationId}`,
    });
    const afterReload = JSON.parse(
      JSON.stringify(completed.value),
    ) as GameState;
    const repeated = advance(afterReload, operation.dueMinute);
    expect(repeated.ok).toBe(true);
    if (!repeated.ok) return;
    expect(repeated.value.accounts["account.player.cash"]?.balanceCents).toBe(
      27_500,
    );
    expect(repeated.value.journal).toHaveLength(completed.value.journal.length);
  });

  it("unlocks contacts on completed work and refreshes offers from the seeded stream", () => {
    const state = initial();
    const originalOfferIds = state.personal.offers.map(
      (offer) => offer.offerId,
    );
    const documentsOffer = state.personal.offers.find(
      (offer) => offer.definitionId === "job.deliver-documents",
    );
    expect(documentsOffer).toBeDefined();
    if (!documentsOffer) return;
    const started = execute(state, {
      type: "startJob",
      requestId: "deliver-documents",
      offerId: documentsOffer.offerId,
    });
    if (!started.ok) throw new Error(started.error.message);
    const operation = started.value.personal.operations[0]!;
    const completed = advance(started.value, operation.dueMinute);
    if (!completed.ok) throw new Error(completed.error.message);
    expect(
      completed.value.personal.contacts.some(
        (contact) => contact.id === "contact.marta-dispatcher",
      ),
    ).toBe(true);

    const refreshed = advance(completed.value, 1_440);
    const replay = advance(completed.value, 1_440);
    expect(refreshed.ok).toBe(true);
    expect(replay.ok).toBe(true);
    if (!refreshed.ok || !replay.ok) return;
    expect(refreshed.value.personal.offers).toEqual(
      replay.value.personal.offers,
    );
    expect(
      refreshed.value.personal.offers.map((offer) => offer.offerId),
    ).not.toEqual(originalOfferIds);
    expect(
      refreshed.value.personal.offers.every(
        (offer) => offer.expiresAtMinute === 2_880,
      ),
    ).toBe(true);
  });

  it("rejects concurrent work, unmet contacts and missing transport atomically", () => {
    let state = initial();
    const fallback = execute(state, {
      type: "startJob",
      requestId: "job-one",
      offerId: FALLBACK_OFFER_ID,
    });
    if (!fallback.ok) throw new Error(fallback.error.message);
    const beforeSecond = canonicalState(fallback.value);
    const second = execute(fallback.value, {
      type: "startJob",
      requestId: "job-two",
      offerId: FALLBACK_OFFER_ID,
    });
    expect(second).toMatchObject({
      ok: false,
      error: { code: "ACTIVE_OPERATION" },
    });
    expect(canonicalState(fallback.value)).toBe(beforeSecond);

    state = {
      ...state,
      personal: {
        ...state.personal,
        offers: [
          {
            offerId: "test.transport-offer",
            definitionId: "job.transport-goods",
            expiresAtMinute: 1_440,
          },
        ],
      },
    };
    const noContact = execute(state, {
      type: "startJob",
      requestId: "transport-no-contact",
      offerId: "test.transport-offer",
    });
    expect(noContact).toMatchObject({
      ok: false,
      error: { code: "INVALID_JOB" },
    });

    const connected = {
      ...state,
      personal: {
        ...state.personal,
        contacts: [
          ...state.personal.contacts,
          {
            id: "contact.marta-dispatcher",
            name: "Marta Ruiz",
            role: "Dock dispatcher",
            metMinute: 0,
          },
        ],
      },
    };
    const noVehicle = execute(connected, {
      type: "startJob",
      requestId: "transport-no-vehicle",
      offerId: "test.transport-offer",
    });
    expect(noVehicle).toMatchObject({
      ok: false,
      error: { code: "INVALID_JOB" },
    });
    expect(noVehicle.ok ? "" : noVehicle.error.message).toMatch(/transport/i);
  });

  it("purchases transport with a balanced ledger entry and rejects an unaffordable vehicle", () => {
    const state = initial();
    const purchase = execute(state, {
      type: "purchaseVehicle",
      requestId: "buy-bicycle",
      vehicleDefinitionId: "vehicle.bicycle",
    });
    expect(purchase.ok).toBe(true);
    if (!purchase.ok) return;
    expect(purchase.value.accounts["account.player.cash"]?.balanceCents).toBe(
      10_000,
    );
    expect(
      purchase.value.accounts["account.asset.vehicles"]?.balanceCents,
    ).toBe(15_000);
    expect(purchase.value.personal.vehicles).toHaveLength(1);
    expect(purchase.value.journal.at(-1)?.cause).toBe("vehicle_purchase");
    expect(
      purchase.value.journal
        .at(-1)
        ?.postings.reduce((sum, posting) => sum + posting.deltaCents, 0),
    ).toBe(0);
    const beforeUnaffordable = canonicalState(purchase.value);
    const tooExpensive = execute(purchase.value, {
      type: "purchaseVehicle",
      requestId: "buy-van",
      vehicleDefinitionId: "vehicle.panel-van",
    });
    expect(tooExpensive).toMatchObject({
      ok: false,
      error: { code: "INSUFFICIENT_FUNDS" },
    });
    expect(canonicalState(purchase.value)).toBe(beforeUnaffordable);
  });

  it("accrues daily costs as arrears, offers cheaper housing, and supports repayment", () => {
    const created = initial({ cash: 1_000 });
    const firstDay = advance(created, 1_440);
    expect(firstDay.ok).toBe(true);
    if (!firstDay.ok) return;
    expect(
      firstDay.value.accounts["account.player.cash"]?.balanceCents,
    ).toBeGreaterThanOrEqual(0);
    expect(firstDay.value.personal.arrearsCents).toBe(5_000);
    expect(
      firstDay.value.accounts["account.player.arrears"]?.balanceCents,
    ).toBe(-5_000);

    const fallback = execute(firstDay.value, {
      type: "startJob",
      requestId: "earn-for-arrears",
      offerId: FALLBACK_OFFER_ID,
    });
    if (!fallback.ok) throw new Error(fallback.error.message);
    const work = advance(fallback.value, 1_455);
    if (!work.ok) throw new Error(work.error.message);
    const moved = execute(work.value, {
      type: "changeHousing",
      requestId: "move-to-motel",
      housingId: "housing.motel",
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    expect(moved.value.personal.housingId).toBe("housing.motel");
    const payment = execute(moved.value, {
      type: "payArrears",
      requestId: "repay-arrears",
      amountCents: 2_500,
    });
    expect(payment.ok).toBe(true);
    if (!payment.ok) return;
    expect(payment.value.personal.arrearsCents).toBe(2_500);
    expect(payment.value.accounts["account.player.cash"]?.balanceCents).toBe(
      750,
    );

    const laterCosts = advance(payment.value, 2_880);
    expect(laterCosts.ok).toBe(true);
    if (!laterCosts.ok) return;
    expect(laterCosts.value.personal.arrearsCents).toBe(6_000);
    expect(validateState(laterCosts.value).ok).toBe(true);
  });

  it("keeps guaranteed fallback work disabled on Hardcore", () => {
    const state = initial({ difficulty: "hardcore" });
    const result = execute(state, {
      type: "startJob",
      requestId: "hardcore-fallback",
      offerId: FALLBACK_OFFER_ID,
    });
    expect(result).toMatchObject({ ok: false, error: { code: "INVALID_JOB" } });
  });
});
