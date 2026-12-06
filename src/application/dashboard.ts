import { EVENT_DEFINITIONS } from "../content/events";
import { BUSINESS_DEFINITIONS } from "../content/business";
import { PROPERTY_DEFINITIONS } from "../content/city";
import { EMPLOYEE_DEFINITIONS } from "../content/workforce";
import {
  getDailyExpenseAmountCents,
  getFinancialReport,
  getLoanInstallmentBreakdown,
  type GameState,
} from "../engine";

const MINUTES_PER_DAY = 1_440;
const ATTENTION_ITEM_LIMIT = 4;

export type DashboardAttentionItem = {
  id: string;
  title: string;
  detail: string;
  application: "messages" | "management" | "legal";
  dueMinute: number | null;
  createdMinute: number;
};

export type DashboardDevelopmentProject = {
  propertyId: string;
  propertyName: string;
  dueMinute: number;
};

export type ScheduledObligation = {
  id: string;
  label: string;
  dueMinute: number;
  amountCents: number;
  fundingSource: "Personal cash" | "Business funds";
  application: "banking" | "properties" | "personnel";
};

export type DashboardCashOutlook = {
  totalArrearsCents: number;
  dailyPersonalCostsCents: number;
  incomeAverageCents: number | null;
  incomeDays: number;
  obligations: ScheduledObligation[];
  obligationsTotalCents: number | null;
};

const eventDefinitionById = new Map(
  EVENT_DEFINITIONS.map((definition) => [definition.id, definition]),
);
const propertyDefinitionById = new Map(
  PROPERTY_DEFINITIONS.map((definition) => [definition.id, definition]),
);
const businessDefinitionById = new Map(
  BUSINESS_DEFINITIONS.map((definition) => [definition.id, definition]),
);
const employeeDefinitionById = new Map(
  EMPLOYEE_DEFINITIONS.map((definition) => [definition.id, definition]),
);

export function getDashboardAttentionItems(
  state: GameState,
): DashboardAttentionItem[] {
  const items: DashboardAttentionItem[] = [];

  for (const event of state.eventSystem.events) {
    if (event.status !== "pending") continue;
    const definition = eventDefinitionById.get(event.definitionId);
    items.push({
      id: `message:${event.eventId}`,
      title: definition?.headline ?? "Decision waiting",
      detail: event.dueMinute === null ? "Messages" : "Messages · deadline",
      application: "messages",
      dueMinute: event.dueMinute,
      createdMinute: event.createdMinute,
    });
  }

  for (const exception of state.managementState.exceptions) {
    if (exception.status !== "open") continue;
    items.push({
      id: `management:${exception.exceptionId}`,
      title: "Management review",
      detail: exception.reason,
      application: "management",
      dueMinute: null,
      createdMinute: exception.createdMinute,
    });
  }

  for (const investigation of state.eventSystem.investigations) {
    if (investigation.status !== "active") continue;
    items.push({
      id: `legal:${investigation.caseId}`,
      title: "Active investigation",
      detail: `Severity ${investigation.severity} · ${investigation.targetType}`,
      application: "legal",
      dueMinute: null,
      createdMinute: investigation.openedMinute,
    });
  }

  return items.sort(
    (first, second) =>
      (first.dueMinute ?? Number.MAX_SAFE_INTEGER) -
        (second.dueMinute ?? Number.MAX_SAFE_INTEGER) ||
      first.createdMinute - second.createdMinute ||
      compareText(first.id, second.id),
  );
}

export function visibleDashboardAttentionItems(
  state: GameState,
): DashboardAttentionItem[] {
  return getDashboardAttentionItems(state).slice(0, ATTENTION_ITEM_LIMIT);
}

export function getPlayerDevelopmentProjects(
  state: GameState,
): DashboardDevelopmentProject[] {
  return state.territoryState.developmentProjects
    .filter(
      (project) =>
        project.ownerId === state.playerId && project.status === "building",
    )
    .filter((project) =>
      state.realEstate.properties.some(
        (property) =>
          property.propertyId === project.propertyId &&
          property.ownerId === state.playerId,
      ),
    )
    .map((project) => ({
      propertyId: project.propertyId,
      propertyName:
        propertyDefinitionById.get(project.propertyId)?.name ??
        "Property development",
      dueMinute: project.dueMinute,
    }))
    .sort(
      (first, second) =>
        first.dueMinute - second.dueMinute ||
        compareText(first.propertyId, second.propertyId),
    );
}

export function getDashboardCashOutlook(
  state: GameState,
): DashboardCashOutlook {
  const report = getFinancialReport(state);
  const totalArrearsCents = report.otherArrearsCents + report.loanArrearsCents;
  const rentCents = state.personal.homePropertyId
    ? 0
    : getDailyExpenseAmountCents(
        state.personal.housingId,
        state.personal.difficulty,
        "rent",
      );
  const livingCents = getDailyExpenseAmountCents(
    state.personal.housingId,
    state.personal.difficulty,
    "living",
  );
  const dailyPersonalCostsCents = rentCents + livingCents;
  const obligations = getScheduledObligations(state);
  const obligationsTotalCents = sumSafe(
    obligations.map((item) => item.amountCents),
  );
  const income = getRecentPersonalCashIncome(state);

  return {
    totalArrearsCents,
    dailyPersonalCostsCents,
    incomeAverageCents: income.averageCents,
    incomeDays: income.days,
    obligations,
    obligationsTotalCents,
  };
}

function getScheduledObligations(state: GameState): ScheduledObligation[] {
  const horizon = Math.min(
    Number.MAX_SAFE_INTEGER,
    state.clockMinute + MINUTES_PER_DAY,
  );
  const obligations: ScheduledObligation[] = [];

  for (const task of state.scheduledTasks) {
    if (task.dueMinute < state.clockMinute || task.dueMinute > horizon)
      continue;

    if (task.kind === "daily_expense") {
      if (task.expense === "rent" && state.personal.homePropertyId) continue;
      const amountCents = getDailyExpenseAmountCents(
        state.personal.housingId,
        state.personal.difficulty,
        task.expense,
      );
      obligations.push({
        id: task.id,
        label: task.expense === "rent" ? "Home rent" : "Living costs",
        dueMinute: task.dueMinute,
        amountCents,
        fundingSource: "Personal cash",
        application: "banking",
      });
      continue;
    }

    if (task.kind === "property_rent") {
      const lease = state.realEstate.leases.find(
        (entry) =>
          entry.leaseId === task.leaseId &&
          entry.status === "active" &&
          entry.tenantId === state.playerId &&
          entry.nextRentMinute === task.dueMinute,
      );
      if (lease)
        obligations.push({
          id: task.id,
          label: `Property rent · ${propertyDefinitionById.get(lease.propertyId)?.name ?? "leased property"}`,
          dueMinute: task.dueMinute,
          amountCents: lease.dailyRentCents,
          fundingSource: "Personal cash",
          application: "properties",
        });
      continue;
    }

    if (task.kind === "employee_payroll") {
      const employee = state.workforceState.employees.find(
        (entry) =>
          entry.employeeId === task.employeeId &&
          entry.status === "active" &&
          entry.nextPayrollMinute === task.dueMinute,
      );
      const business = employee?.assignedBusinessId
        ? state.businessState.businesses.find(
            (entry) =>
              entry.businessId === employee.assignedBusinessId &&
              entry.ownerId === state.playerId &&
              entry.status === "active",
          )
        : undefined;
      const definition = employee
        ? employeeDefinitionById.get(employee.definitionId)
        : undefined;
      if (employee && business && definition)
        obligations.push({
          id: task.id,
          label: `Payroll · ${businessDefinitionById.get(business.definitionId)?.name ?? "business"}`,
          dueMinute: task.dueMinute,
          amountCents: definition.dailyWageCents,
          fundingSource: "Business funds",
          application: "personnel",
        });
      continue;
    }

    if (task.kind === "loan_installment") {
      const loan = state.loanState.loans.find(
        (entry) =>
          entry.loanId === task.loanId &&
          entry.status === "active" &&
          entry.nextPaymentMinute === task.dueMinute,
      );
      const installment = loan ? getLoanInstallmentBreakdown(loan) : null;
      if (installment)
        obligations.push({
          id: task.id,
          label: `Loan installment ${task.installmentNumber} of 12`,
          dueMinute: task.dueMinute,
          amountCents: installment.totalCents,
          fundingSource: "Personal cash",
          application: "banking",
        });
    }
  }

  return obligations.sort(
    (first, second) =>
      first.dueMinute - second.dueMinute ||
      compareText(first.label, second.label),
  );
}

function getRecentPersonalCashIncome(state: GameState): {
  averageCents: number | null;
  days: number;
} {
  const currentDayStart =
    Math.floor(state.clockMinute / MINUTES_PER_DAY) * MINUTES_PER_DAY;
  const days = Math.min(7, Math.floor(state.clockMinute / MINUTES_PER_DAY));
  if (days === 0) return { averageCents: null, days };

  const startMinute = currentDayStart - days * MINUTES_PER_DAY;
  const incomeCauses = new Set([
    "job_payment",
    "scheduled_credit",
    "campaign_reward",
    "property_rent_income",
  ]);
  let totalCents = 0;
  for (const transaction of state.journal) {
    if (
      transaction.minute < startMinute ||
      transaction.minute >= currentDayStart ||
      !incomeCauses.has(transaction.cause)
    )
      continue;
    for (const posting of transaction.postings) {
      if (
        posting.accountId === "account.player.cash" &&
        posting.deltaCents > 0
      ) {
        totalCents += posting.deltaCents;
        if (!Number.isSafeInteger(totalCents))
          return { averageCents: null, days };
      }
    }
  }
  return { averageCents: Math.floor(totalCents / days), days };
}

function sumSafe(values: readonly number[]): number | null {
  let sum = 0;
  for (const value of values) {
    sum += value;
    if (!Number.isSafeInteger(sum)) return null;
  }
  return sum;
}

function compareText(first: string, second: string): number {
  return first < second ? -1 : first > second ? 1 : 0;
}
