import { describe, expect, it } from "vitest";
import {
  advance,
  campaignPredicateSatisfied,
  createInitialState,
  evaluateCampaign,
  execute,
  getCampaignDashboardData,
  getCityRankings,
  validateState,
} from "../../src/engine";
import {
  CONTACT_DEFINITIONS,
  VEHICLE_DEFINITIONS,
} from "../../src/content/personal";
import { recordLedgerTransaction } from "../../src/engine/ledger";
import { createEnvelope, decodeSave } from "../../src/persistence/save";
import type { GameState } from "../../src/engine/types";
import { validateCampaignContent } from "../../src/content/campaign";

function initial(cash = 100_000) {
  const result = createInitialState({
    seed: 1986,
    startingCashCents: cash,
    playerName: "Mia Chen",
  });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

describe("M13 campaign, arcs and rankings", () => {
  it("validates declarative chapters, achievements and contact arc references", () => {
    expect(validateCampaignContent()).toEqual([]);
  });

  it("completes the faction route, records its reward once and preserves it after reload", () => {
    let state = initial();
    const documents = state.personal.offers.find(
      (offer) => offer.definitionId === "job.deliver-documents",
    );
    expect(documents).toBeDefined();
    if (!documents) return;
    const started = execute(state, {
      type: "startJob",
      requestId: "campaign-documents",
      offerId: documents.offerId,
    });
    if (!started.ok) throw new Error(started.error.message);
    const completed = advance(
      started.value,
      started.value.personal.operations[0]!.dueMinute,
    );
    if (!completed.ok) throw new Error(completed.error.message);
    const joined = execute(completed.value, {
      type: "joinOrganization",
      requestId: "campaign-join",
      organizationId: "organization.moretti-family",
    });
    if (!joined.ok) throw new Error(joined.error.message);
    state = joined.value;

    expect(state.campaignState.completions[0]).toMatchObject({
      objectiveId: "chapter.nobody",
      pathId: "faction-introduction",
      rewardCents: 10_000,
    });
    expect(getCampaignDashboardData(state).chapters[1]?.available).toBe(true);
    expect(
      state.journal.filter(
        (transaction) => transaction.cause === "campaign_reward",
      ),
    ).toHaveLength(1);
    expect(validateState(state)).toEqual({ ok: true, value: true });

    const envelope = createEnvelope({
      profileId: "campaign-test",
      profileName: "Mia Chen",
      wallNowMs: 10_000,
      difficulty: "standard",
      clock: {
        lastCreditedWallMs: 10_000,
        remainderMs: 0,
        gameMinuteMs: 5_000,
      },
      gameState: state,
    });
    const reloaded = decodeSave(JSON.stringify(envelope));
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;
    const left = execute(reloaded.value.gameState, {
      type: "leaveOrganization",
      requestId: "leave-after-campaign",
    });
    expect(left.ok).toBe(true);
    if (!left.ok) return;
    expect(left.value.campaignState.completions[0]?.objectiveId).toBe(
      "chapter.nobody",
    );
    const repeated = execute(left.value, {
      type: "transfer",
      requestId: "after-campaign-reload",
      fromAccountId: "account.player.cash",
      toAccountId: "account.external.world",
      amountCents: 1,
    });
    expect(repeated.ok).toBe(true);
    if (!repeated.ok) return;
    expect(
      repeated.value.journal.filter(
        (transaction) => transaction.cause === "campaign_reward",
      ),
    ).toHaveLength(1);
    expect(repeated.value.campaignState.completions).toHaveLength(1);
  });

  it("supports an independent commercial route and keeps objectives historical", () => {
    let state = initial(10_000_000);
    const moreContacts = CONTACT_DEFINITIONS.slice(1, 3).map((definition) => ({
      id: definition.id,
      name: definition.namePool[0]!,
      role: definition.role,
      metMinute: 0,
    }));
    state = {
      ...state,
      personal: {
        ...state.personal,
        contacts: [...state.personal.contacts, ...moreContacts],
      },
    };
    const bicycle = VEHICLE_DEFINITIONS.find(
      (entry) => entry.id === "vehicle.bicycle",
    )!;
    const purchased = execute(state, {
      type: "purchaseVehicle",
      requestId: "campaign-bicycle",
      vehicleDefinitionId: bicycle.id,
    });
    if (!purchased.ok) throw new Error(purchased.error.message);
    const income = recordLedgerTransaction(purchased.value, {
      requestId: "campaign-earned-income",
      minute: 0,
      cause: "job_payment",
      postings: [
        { accountId: "account.external.world", deltaCents: -100_000 },
        { accountId: "account.player.cash", deltaCents: 100_000 },
      ],
    });
    if (!income.ok) throw new Error(income.error.message);
    const progressed = evaluateCampaign(income.value, true);
    expect(progressed.ok).toBe(true);
    if (!progressed.ok) return;
    expect(progressed.value.campaignState.completions[0]).toMatchObject({
      objectiveId: "chapter.nobody",
      pathId: "independent-start",
    });
    expect(progressed.value.campaignState.lifetimeIncomeCents).toBe(100_000);
    const repeatedReview = execute(progressed.value, {
      type: "transfer",
      requestId: "campaign-income-cursor",
      fromAccountId: "account.player.cash",
      toAccountId: "account.external.world",
      amountCents: 1,
    });
    expect(repeatedReview.ok).toBe(true);
    if (repeatedReview.ok)
      expect(repeatedReview.value.campaignState.lifetimeIncomeCents).toBe(
        100_000,
      );
    expect(validateState(progressed.value)).toEqual({ ok: true, value: true });
  });

  it("requires 30 full days of uninterrupted 40% district influence", () => {
    let state = initial();
    const districtId = "district.southside";
    const allShares = Object.fromEntries(
      Object.entries(state.territoryState.districtInfluence).map(
        ([id, district]) => [
          id,
          {
            ...district,
            shares: { independent: 0, "organization.moretti-family": 100 },
          },
        ],
      ),
    );
    state = {
      ...state,
      territoryState: {
        ...state.territoryState,
        districtInfluence: {
          ...allShares,
          [districtId]: {
            ...allShares[districtId]!,
            shares: { independent: 40, "organization.moretti-family": 60 },
          },
        },
      },
    };
    const began = evaluateCampaign(state, true);
    if (!began.ok) throw new Error(began.error.message);
    state = began.value;
    const requirement = {
      kind: "sustained_district_share",
      minimumPercent: 40,
      days: 30,
    } as const;
    expect(campaignPredicateSatisfied(state, requirement)).toBe(false);
    const beforeBoundary: GameState = {
      ...state,
      clockMinute: 30 * 1_440 - 1,
    };
    expect(campaignPredicateSatisfied(beforeBoundary, requirement)).toBe(false);
    const atBoundary: GameState = {
      ...state,
      clockMinute: 30 * 1_440,
    };
    expect(campaignPredicateSatisfied(atBoundary, requirement)).toBe(true);

    const lostInfluence: GameState = {
      ...atBoundary,
      territoryState: {
        ...atBoundary.territoryState,
        districtInfluence: {
          ...atBoundary.territoryState.districtInfluence,
          [districtId]: {
            ...atBoundary.territoryState.districtInfluence[districtId]!,
            shares: { independent: 39, "organization.moretti-family": 61 },
          },
        },
      },
    };
    const reset = evaluateCampaign(lostInfluence, true);
    if (!reset.ok) throw new Error(reset.error.message);
    expect(
      reset.value.campaignState.influenceSinceMinute[districtId],
    ).toBeUndefined();
    expect(campaignPredicateSatisfied(reset.value, requirement)).toBe(false);
  });

  it("shows contact arcs, permanent achievements and estimated city rankings", () => {
    const state = initial();
    const campaign = getCampaignDashboardData(state);
    expect(campaign.chapters).toHaveLength(9);
    expect(campaign.chapters[0]?.available).toBe(true);
    expect(campaign.chapters[1]?.available).toBe(false);
    expect(
      campaign.capabilities.find((entry) => entry.id === "transport")
        ?.available,
    ).toBe(false);
    expect(campaign.contactArcs.length).toBeGreaterThanOrEqual(3);
    expect(
      campaign.achievements.some((entry) => entry.title === "First Paycheck"),
    ).toBe(true);

    const rankings = getCityRankings(state);
    expect(rankings.length).toBeGreaterThanOrEqual(5);
    expect(rankings.some((row) => row.name === "Moretti Family")).toBe(true);
    expect(
      rankings.every((row) => row.estimatedWealth.startsWith("Estimated ")),
    ).toBe(true);
    expect(rankings.every((row) => !("treasuryCents" in row))).toBe(true);
  });
});
