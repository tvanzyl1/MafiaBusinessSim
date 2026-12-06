import { describe, expect, it } from "vitest";
import { createInitialState, type GameState } from "../../src/engine";
import { FALLBACK_OFFER_ID } from "../../src/engine/personal";
import {
  formatNavigationBadge,
  getNavigationBadges,
  navigationAccessibleName,
} from "../../src/ui/navigationBadges";

function initial(): GameState {
  const created = createInitialState({
    seed: 1901,
    startingCashCents: 25_000,
    playerName: "Badge Reader",
  });
  if (!created.ok) throw new Error(created.error.message);
  return created.value;
}

describe("actionable application badges", () => {
  it("counts current offers, pending decisions, unowned vehicles and open cases only", () => {
    const state = initial();
    const rotatingJob = state.personal.offers[0]!.definitionId;
    state.personal.offers = [
      {
        offerId: "offer.current-1",
        definitionId: rotatingJob,
        expiresAtMinute: 10,
      },
      {
        offerId: "offer.current-2",
        definitionId: rotatingJob,
        expiresAtMinute: 10,
      },
      {
        offerId: "offer.expired",
        definitionId: rotatingJob,
        expiresAtMinute: 0,
      },
      {
        offerId: FALLBACK_OFFER_ID,
        definitionId: "job.guaranteed-fallback",
        expiresAtMinute: 10,
      },
    ];
    state.eventSystem.events = [
      {
        eventId: "event.pending",
        definitionId: "event.test",
        targetType: "player",
        targetId: state.playerId,
        createdMinute: 0,
        dueMinute: null,
        status: "pending",
        selectedChoiceId: null,
        settlementId: null,
        chainDepth: 0,
        deferredOffline: false,
      },
      {
        eventId: "event.resolved",
        definitionId: "event.test",
        targetType: "player",
        targetId: state.playerId,
        createdMinute: 0,
        dueMinute: null,
        status: "resolved",
        selectedChoiceId: "choice.test",
        settlementId: null,
        chainDepth: 0,
        deferredOffline: false,
      },
    ];
    state.eventSystem.news = [
      {
        newsId: "news.city",
        minute: 0,
        headline: "A city announcement",
        body: "No response required.",
        eventId: null,
      },
    ];
    state.personal.vehicles = [
      {
        vehicleId: "vehicle-owned",
        definitionId: "vehicle.bicycle",
        purchasedMinute: 0,
        cargoCapacityUnits: 1,
        upgradeLevel: 0,
        condition: 100,
        assignedOperationId: null,
      },
    ];
    state.managementState.exceptions = [
      {
        exceptionId: "exception.open",
        businessId: "business.test",
        action: "manager_missing",
        reason: "Review this exception",
        createdMinute: 0,
        status: "open",
      },
      {
        exceptionId: "exception.resolved",
        businessId: "business.test",
        action: "manager_missing",
        reason: "Already reviewed",
        createdMinute: 0,
        status: "resolved",
      },
    ];
    state.eventSystem.investigations = [
      {
        caseId: "case.active",
        targetType: "player",
        targetId: state.playerId,
        severity: 1,
        openedMinute: 0,
        status: "active",
      },
      {
        caseId: "case.resolved",
        targetType: "player",
        targetId: state.playerId,
        severity: 1,
        openedMinute: 0,
        status: "resolved",
      },
    ];

    expect(getNavigationBadges(state)).toEqual({
      classifieds: 2,
      messages: 1,
      garage: 3,
      management: 1,
      legal: 1,
    });
  });

  it("hides accessible labels for zero and caps only the visible badge at 99+", () => {
    expect(navigationAccessibleName("messages", "Messages", 0)).toBeUndefined();
    expect(formatNavigationBadge(1)).toBe("1");
    expect(formatNavigationBadge(99)).toBe("99");
    expect(formatNavigationBadge(100)).toBe("99+");
    expect(navigationAccessibleName("messages", "Messages", 1)).toBe(
      "Messages, 1 decision waiting",
    );
    expect(navigationAccessibleName("legal", "Legal", 100)).toBe(
      "Legal, 100 active cases",
    );
  });
});
