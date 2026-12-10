import { describe, expect, it } from "vitest";
import { BUSINESS_DEFINITIONS } from "../../src/content/business";
import { EVENT_DEFINITIONS } from "../../src/content/events";
import { PROPERTY_DEFINITIONS } from "../../src/content/city";
import { EMPLOYEE_DEFINITIONS } from "../../src/content/workforce";
import { createInitialState, type GameState } from "../../src/engine";
import {
  getDashboardAttentionItems,
  getDashboardCashOutlook,
  getPlayerDevelopmentProjects,
} from "../../src/application/dashboard";

function initial(
  difficulty: "casual" | "standard" | "ruthless" | "hardcore" = "standard",
): GameState {
  const created = createInitialState({
    seed: 2020,
    startingCashCents: 1_000_000,
    playerName: "Dashboard Test",
    difficulty,
  });
  if (!created.ok) throw new Error(created.error.message);
  return created.value;
}

describe("M20 dashboard projections", () => {
  it("lists pending decisions before other attention and excludes news and resolved records", () => {
    const state = initial();
    const definitionId = EVENT_DEFINITIONS[0]!.id;
    state.eventSystem.events = [
      {
        eventId: "event-later",
        definitionId,
        targetType: "player",
        targetId: state.playerId,
        createdMinute: 1,
        dueMinute: 60,
        status: "pending",
        selectedChoiceId: null,
        settlementId: null,
        chainDepth: 0,
        deferredOffline: false,
      },
      {
        eventId: "event-sooner",
        definitionId,
        targetType: "player",
        targetId: state.playerId,
        createdMinute: 2,
        dueMinute: 30,
        status: "pending",
        selectedChoiceId: null,
        settlementId: null,
        chainDepth: 0,
        deferredOffline: false,
      },
      {
        eventId: "event-no-deadline",
        definitionId,
        targetType: "player",
        targetId: state.playerId,
        createdMinute: 3,
        dueMinute: null,
        status: "pending",
        selectedChoiceId: null,
        settlementId: null,
        chainDepth: 0,
        deferredOffline: false,
      },
      {
        eventId: "event-resolved",
        definitionId,
        targetType: "player",
        targetId: state.playerId,
        createdMinute: 4,
        dueMinute: 20,
        status: "resolved",
        selectedChoiceId: "choice.done",
        settlementId: null,
        chainDepth: 0,
        deferredOffline: false,
      },
    ];
    state.eventSystem.news = [
      {
        newsId: "news-no-action",
        minute: 5,
        headline: "City report",
        body: "No action needed.",
        eventId: null,
      },
    ];
    state.managementState.exceptions = [
      {
        exceptionId: "exception-open",
        businessId: "business-one",
        action: "reorder",
        reason: "Review supplier stock",
        createdMinute: 10,
        status: "open",
      },
      {
        exceptionId: "exception-done",
        businessId: "business-one",
        action: "reorder",
        reason: "Resolved",
        createdMinute: 11,
        status: "resolved",
      },
    ];
    state.eventSystem.investigations = [
      {
        caseId: "case-open",
        targetType: "player",
        targetId: state.playerId,
        severity: 2,
        openedMinute: 12,
        status: "active",
      },
    ];

    const items = getDashboardAttentionItems(state);
    expect(items.map((item) => item.id)).toEqual([
      "message:event-sooner",
      "message:event-later",
      "message:event-no-deadline",
      "management:exception-open",
      "legal:case-open",
    ]);
    expect(items.map((item) => item.application)).toEqual([
      "messages",
      "messages",
      "messages",
      "management",
      "legal",
    ]);
  });

  it("shows only the player's active building projects", () => {
    const state = initial();
    const [ownedBuilding, ownedComplete, rivalBuilding] =
      PROPERTY_DEFINITIONS.slice(0, 3);
    if (!ownedBuilding || !ownedComplete || !rivalBuilding)
      throw new Error("Property fixtures are missing.");
    state.realEstate.properties = state.realEstate.properties.map((property) =>
      property.propertyId === ownedBuilding.id ||
      property.propertyId === ownedComplete.id
        ? { ...property, ownerId: state.playerId }
        : property,
    );
    state.territoryState.developmentProjects = [
      {
        propertyId: ownedBuilding.id,
        ownerId: state.playerId,
        startedMinute: 0,
        dueMinute: 1_440,
        costCents: 100_000,
        status: "building",
        settlementId: null,
      },
      {
        propertyId: ownedComplete.id,
        ownerId: state.playerId,
        startedMinute: 0,
        dueMinute: 1_000,
        costCents: 100_000,
        status: "completed",
        settlementId: "settlement:complete",
      },
      {
        propertyId: rivalBuilding.id,
        ownerId: "rival-owner",
        startedMinute: 0,
        dueMinute: 500,
        costCents: 100_000,
        status: "building",
        settlementId: null,
      },
    ];

    expect(getPlayerDevelopmentProjects(state)).toEqual([
      {
        propertyId: ownedBuilding.id,
        propertyName: ownedBuilding.name,
        dueMinute: 1_440,
      },
    ]);
  });

  it("uses difficulty-settlement amounts and includes obligations due at the 24-hour boundary", () => {
    const expectedDailyCosts = {
      casual: 4_250,
      standard: 5_000,
      ruthless: 5_750,
      hardcore: 6_250,
    } as const;
    for (const difficulty of Object.keys(expectedDailyCosts) as Array<
      keyof typeof expectedDailyCosts
    >) {
      expect(
        getDashboardCashOutlook(initial(difficulty)).dailyPersonalCostsCents,
      ).toBe(expectedDailyCosts[difficulty]);
    }

    const state = initial();
    const property = PROPERTY_DEFINITIONS[0]!;
    const businessDefinition = BUSINESS_DEFINITIONS[0]!;
    const employeeDefinition = EMPLOYEE_DEFINITIONS[0]!;
    const currentMinute = state.clockMinute;
    state.scheduledTasks = [
      {
        id: "task-home-rent",
        dueMinute: currentMinute + 1_440,
        phase: 1,
        kind: "daily_expense",
        expense: "rent",
      },
      {
        id: "task-home-living",
        dueMinute: currentMinute + 1_440,
        phase: 2,
        kind: "daily_expense",
        expense: "living",
      },
      {
        id: "task-outside-window",
        dueMinute: currentMinute + 1_441,
        phase: 1,
        kind: "daily_expense",
        expense: "rent",
      },
      {
        id: "task-property-rent",
        dueMinute: currentMinute + 1_440,
        phase: 1,
        kind: "property_rent",
        leaseId: "lease-player",
      },
      {
        id: "task-payroll",
        dueMinute: currentMinute + 1_440,
        phase: 1,
        kind: "employee_payroll",
        employeeId: "employee-player",
      },
      {
        id: "task-loan",
        dueMinute: currentMinute + 1_440,
        phase: 4,
        kind: "loan_installment",
        loanId: "loan-player",
        installmentNumber: 1,
      },
    ];
    state.realEstate.leases = [
      {
        leaseId: "lease-player",
        propertyId: property.id,
        landlordId: "owner-private",
        tenantId: state.playerId,
        tenantName: state.personal.playerName,
        tenantProfileId: null,
        dailyRentCents: 3_600,
        startedMinute: 0,
        endsAtMinute: 30_000,
        nextRentMinute: currentMinute + 1_440,
        depositHeldCents: 7_200,
        arrearsCents: 0,
        status: "active",
      },
    ];
    state.businessState.businesses = [
      {
        businessId: "business-player",
        name: "Player Shop",
        definitionId: businessDefinition.id,
        propertyId: property.id,
        ownerId: state.playerId,
        status: "active",
        establishedMinute: 0,
        isOpen: true,
        pricePerCustomerCents: businessDefinition.pricePerCustomerCents,
        stockUnits: 0,
        stockCostCents: 0,
        staffingUnits: 1,
        upgradeLevel: 0,
        equipmentCondition: 100,
        arrearsCents: 0,
        nextTradeMinute: currentMinute + 60,
        customersServed: 0,
        revenueCents: 0,
        costOfGoodsCents: 0,
        operatingCostCents: 0,
        assignedEmployeeIds: ["employee-player"],
        inboundUnits: 0,
        inboundCostCents: 0,
      },
    ];
    state.workforceState.employees = [
      {
        employeeId: "employee-player",
        definitionId: employeeDefinition.id,
        role: employeeDefinition.role,
        status: "active",
        hiredMinute: 0,
        assignedBusinessId: "business-player",
        assignedOperationId: null,
        nextPayrollMinute: currentMinute + 1_440,
        payrollArrearsCents: 0,
      },
    ];
    state.loanState.loans = [
      {
        loanId: "loan-player",
        principalCents: 120_000,
        outstandingPrincipalCents: 120_000,
        arrearsCents: 0,
        installmentsProcessed: 0,
        startedMinute: 0,
        nextPaymentMinute: currentMinute + 1_440,
        disbursementTransactionId: "journal-loan",
        status: "active",
      },
    ];

    const outlook = getDashboardCashOutlook(state);
    expect(outlook.obligations.map((item) => item.id)).toEqual([
      "task-home-rent",
      "task-home-living",
      "task-loan",
      "task-payroll",
      "task-property-rent",
    ]);
    expect(outlook.obligationsTotalCents).toBe(
      4_000 + 1_000 + 11_200 + employeeDefinition.dailyWageCents + 3_600,
    );
    expect(
      outlook.obligations.find((item) => item.id === "task-payroll")
        ?.fundingSource,
    ).toBe("Business funds");
    expect(
      outlook.obligations.some((item) => item.id === "task-outside-window"),
    ).toBe(false);
  });

  it("averages personal cash income over seven full days and excludes non-income credits", () => {
    const state = initial();
    state.clockMinute = 8 * 1_440 + 300;
    state.journal = [
      {
        id: "income-before-window",
        minute: 1_439,
        cause: "job_payment",
        requestId: "before-window",
        postings: [{ accountId: "account.player.cash", deltaCents: 100_000 }],
      },
      {
        id: "income-job",
        minute: 1_440,
        cause: "job_payment",
        requestId: "job-income",
        postings: [{ accountId: "account.player.cash", deltaCents: 7_000 }],
      },
      {
        id: "income-rent",
        minute: 2 * 1_440,
        cause: "property_rent_income",
        requestId: "rent-income",
        postings: [{ accountId: "account.player.cash", deltaCents: 14_000 }],
      },
      {
        id: "income-campaign",
        minute: 4 * 1_440,
        cause: "campaign_reward",
        requestId: "campaign-income",
        postings: [{ accountId: "account.player.cash", deltaCents: 7_000 }],
      },
      {
        id: "loan-not-income",
        minute: 5 * 1_440,
        cause: "loan_disbursement",
        requestId: "loan-credit",
        postings: [{ accountId: "account.player.cash", deltaCents: 100_000 }],
      },
      {
        id: "transfer-not-income",
        minute: 6 * 1_440,
        cause: "transfer",
        requestId: "transfer-credit",
        postings: [{ accountId: "account.player.cash", deltaCents: 80_000 }],
      },
      {
        id: "refund-not-income",
        minute: 6 * 1_440 + 1,
        cause: "property_deposit_refund",
        requestId: "refund-credit",
        postings: [{ accountId: "account.player.cash", deltaCents: 60_000 }],
      },
      {
        id: "sale-not-income",
        minute: 6 * 1_440 + 2,
        cause: "property_sale",
        requestId: "sale-credit",
        postings: [{ accountId: "account.player.cash", deltaCents: 50_000 }],
      },
      {
        id: "income-current-day",
        minute: 8 * 1_440,
        cause: "job_payment",
        requestId: "current-day-income",
        postings: [{ accountId: "account.player.cash", deltaCents: 70_000 }],
      },
    ];

    const outlook = getDashboardCashOutlook(state);
    expect(outlook.incomeDays).toBe(7);
    expect(outlook.incomeAverageCents).toBe(4_000);
  });
});
