import {
  ACHIEVEMENT_DEFINITIONS,
  CAMPAIGN_BUSINESS_VALUE_ESTIMATE_CENTS,
  CAMPAIGN_ESTIMATED_WEALTH_BANDS,
  CAMPAIGN_OBJECTIVES,
  CAMPAIGN_REVIEW_INTERVAL_MINUTES,
  CONTACT_ARCS,
  INFLUENCE_SUSTAIN_SHARE_PERCENT,
  validateCampaignContent,
} from "../content/campaign";
import type {
  CampaignPredicate,
  ContactArcPredicate,
} from "../content/campaign";
import { VEHICLE_DEFINITIONS } from "../content/personal";
import { DISTRICT_DEFINITIONS } from "../content/city";
import { recordLedgerTransaction } from "./ledger";
import { hasAppliedRequestId } from "./workingCollections";
import { findArchivedTransaction } from "./journalArchive";
import type {
  CampaignCompletion,
  CampaignReviewTask,
  CampaignState,
  GameState,
  OrganizationRank,
  Result,
} from "./types";

const DAY_MINUTES = 1_440;
const ORGANIZATION_RANKS: readonly OrganizationRank[] = [
  "associate",
  "member",
  "soldier",
  "captain",
  "lieutenant",
  "underboss",
  "boss",
];
const LIFETIME_INCOME_CAUSES = new Set([
  "job_payment",
  "business_trade",
  "property_rent_income",
  "event_resolution",
]);

export type CampaignDashboardData = {
  chapters: Array<{
    id: string;
    chapter: number;
    title: string;
    summary: string;
    completion: CampaignCompletion | null;
    available: boolean;
    paths: Array<{
      id: string;
      label: string;
      complete: boolean;
      requirementsMet: number;
      requirementCount: number;
    }>;
  }>;
  achievements: Array<{
    id: string;
    title: string;
    description: string;
    unlockedMinute: number | null;
  }>;
  contactArcs: Array<{
    id: string;
    title: string;
    contactKnown: boolean;
    completedSteps: number;
    stepCount: number;
    steps: Array<{ id: string; title: string; complete: boolean }>;
  }>;
  capabilities: Array<{
    id: string;
    title: string;
    available: boolean;
    detail: string;
  }>;
  activeChapterId: string | null;
  sandboxOpen: boolean;
};

export type CityRankingRow = {
  organizationId: string;
  name: string;
  isPlayer: boolean;
  estimatedWealth: string;
  wealthRank: number;
  holdings: number;
  holdingsRank: number;
  influencePercent: number;
  influenceRank: number;
};

type RankingDraft = {
  organizationId: string;
  name: string;
  isPlayer: boolean;
  estimatedWealth: string;
  wealthScore: number;
  holdings: number;
  influencePercent: number;
};

export function initializeCampaign(state: GameState): Result<GameState> {
  const contentErrors = validateCampaignContent();
  if (contentErrors.length)
    return failure("INVALID_OPERATION", contentErrors.join(" "));
  const nextReviewMinute = state.clockMinute + CAMPAIGN_REVIEW_INTERVAL_MINUTES;
  const task: CampaignReviewTask = {
    id: taskId(state.nextId),
    dueMinute: nextReviewMinute,
    phase: 6,
    kind: "campaign_review",
  };
  const campaignState: CampaignState = {
    completions: [],
    achievements: [],
    contactArcSteps: [],
    lifetimeIncomeCents: 0,
    journalCursor: 0,
    influenceSinceMinute: {},
    nextReviewMinute,
  };
  const initialized: GameState = {
    ...state,
    stateVersion: state.stateVersion === 10 ? 11 : state.stateVersion,
    campaignState,
    nextId: state.nextId + 1,
    scheduledTasks: [...state.scheduledTasks, task],
  };
  return evaluateCampaign(initialized, true);
}

export function evaluateCampaign(
  initialState: GameState,
  trackInfluence: boolean,
): Result<GameState> {
  let state = initialState;
  const completions = [...state.campaignState.completions];
  const achievements = [...state.campaignState.achievements];
  const contactArcSteps = [...state.campaignState.contactArcSteps];
  const completedIds = new Set(completions.map((entry) => entry.objectiveId));
  let influenceSinceMinute = state.campaignState.influenceSinceMinute;
  const lifetimeIncomeCents = safeCentsSum([
    state.campaignState.lifetimeIncomeCents,
    incomeSinceCursor(state),
  ]);
  const journalCursor =
    state.journalArchive.archivedTransactionCount + state.journal.length;
  if (trackInfluence)
    influenceSinceMinute = updateInfluenceSince(state, influenceSinceMinute);
  state = {
    ...state,
    campaignState: {
      ...state.campaignState,
      influenceSinceMinute,
      contactArcSteps,
      lifetimeIncomeCents,
      journalCursor,
    },
  };

  for (const arc of CONTACT_ARCS) {
    for (let index = 0; index < arc.steps.length; index += 1) {
      const step = arc.steps[index]!;
      if (
        contactArcSteps.some(
          (entry) => entry.arcId === arc.id && entry.stepId === step.id,
        )
      )
        continue;
      if (
        index > 0 &&
        !contactArcSteps.some(
          (entry) =>
            entry.arcId === arc.id && entry.stepId === arc.steps[index - 1]!.id,
        )
      )
        break;
      if (!contactArcStepSatisfied(state, step.predicate)) break;
      contactArcSteps.push({
        arcId: arc.id,
        stepId: step.id,
        completedMinute: state.clockMinute,
      });
    }
  }
  state = {
    ...state,
    campaignState: { ...state.campaignState, contactArcSteps },
  };

  for (const objective of CAMPAIGN_OBJECTIVES) {
    if (completedIds.has(objective.id)) continue;
    const previous = CAMPAIGN_OBJECTIVES.find(
      (entry) => entry.chapter === objective.chapter - 1,
    );
    if (previous && !completedIds.has(previous.id)) continue;
    const path = objective.paths.find((candidate) =>
      candidate.requirements.every((predicate) =>
        campaignPredicateSatisfied(state, predicate),
      ),
    );
    if (!path) continue;
    const requestId = `campaign.reward.${objective.id}`;
    const reward = recordLedgerTransaction(state, {
      requestId,
      minute: state.clockMinute,
      cause: "campaign_reward",
      postings: [
        {
          accountId: "account.external.world",
          deltaCents: -objective.rewardCents,
        },
        { accountId: "account.player.cash", deltaCents: objective.rewardCents },
      ],
    });
    if (!reward.ok) return reward;
    state = reward.value;
    completions.push({
      objectiveId: objective.id,
      pathId: path.id,
      completedMinute: state.clockMinute,
      rewardCents: objective.rewardCents,
      rewardTransactionId: state.journal.at(-1)!.id,
    });
    completedIds.add(objective.id);
  }

  const unlockedIds = new Set(achievements.map((entry) => entry.achievementId));
  for (const achievement of ACHIEVEMENT_DEFINITIONS) {
    if (
      !unlockedIds.has(achievement.id) &&
      campaignPredicateSatisfied(state, achievement.predicate)
    )
      achievements.push({
        achievementId: achievement.id,
        unlockedMinute: state.clockMinute,
      });
  }
  return {
    ok: true,
    value: {
      ...state,
      revision: initialState.revision,
      campaignState: {
        ...state.campaignState,
        completions,
        achievements,
        influenceSinceMinute,
      },
    },
  };
}

export function settleCampaignReviewTask(
  initialState: GameState,
  task: CampaignReviewTask,
): Result<GameState> {
  if (task.dueMinute !== initialState.campaignState.nextReviewMinute)
    return failure("INVALID_TASK", "Campaign review task is stale.");
  const evaluated = evaluateCampaign(initialState, true);
  if (!evaluated.ok) return evaluated;
  const state = evaluated.value;
  const nextReviewMinute = task.dueMinute + CAMPAIGN_REVIEW_INTERVAL_MINUTES;
  if (!Number.isSafeInteger(nextReviewMinute))
    return failure("OVERFLOW", "Campaign review time exceeds safe bounds.");
  const nextTask: CampaignReviewTask = {
    id: taskId(state.nextId),
    dueMinute: nextReviewMinute,
    phase: task.phase,
    kind: "campaign_review",
  };
  return {
    ok: true,
    value: {
      ...state,
      nextId: state.nextId + 1,
      campaignState: { ...state.campaignState, nextReviewMinute },
      scheduledTasks: [...state.scheduledTasks, nextTask],
    },
  };
}

export function validateCampaignState(state: GameState): boolean {
  const campaign = state.campaignState;
  if (
    !campaign ||
    !Number.isSafeInteger(campaign.nextReviewMinute) ||
    campaign.nextReviewMinute <= state.clockMinute ||
    validateCampaignContent().length > 0 ||
    !Array.isArray(campaign.completions) ||
    !Array.isArray(campaign.achievements) ||
    !Array.isArray(campaign.contactArcSteps) ||
    !campaign.influenceSinceMinute ||
    typeof campaign.influenceSinceMinute !== "object" ||
    !Number.isSafeInteger(campaign.lifetimeIncomeCents) ||
    campaign.lifetimeIncomeCents < 0 ||
    !Number.isSafeInteger(campaign.journalCursor) ||
    campaign.journalCursor < 0 ||
    campaign.journalCursor >
      state.journalArchive.archivedTransactionCount + state.journal.length
  )
    return false;
  const reviewTasks = state.scheduledTasks.filter(
    (task) => task.kind === "campaign_review",
  );
  if (
    reviewTasks.length !== 1 ||
    reviewTasks[0]?.dueMinute !== campaign.nextReviewMinute
  )
    return false;
  const completedIds = new Set<string>();
  for (const completion of campaign.completions) {
    const objective = CAMPAIGN_OBJECTIVES.find(
      (entry) => entry.id === completion.objectiveId,
    );
    const path = objective?.paths.find(
      (entry) => entry.id === completion.pathId,
    );
    const transaction = findArchivedTransaction(
      state,
      completion.rewardTransactionId,
    );
    const previous =
      objective &&
      CAMPAIGN_OBJECTIVES.find(
        (entry) => entry.chapter === objective.chapter - 1,
      );
    if (
      !objective ||
      !path ||
      !transaction ||
      transaction.cause !== "campaign_reward" ||
      transaction.requestId !== `campaign.reward.${objective.id}` ||
      !hasAppliedRequestId(state.appliedRequestIds, transaction.requestId) ||
      !transaction.postings.some(
        (posting) =>
          posting.accountId === "account.player.cash" &&
          posting.deltaCents === completion.rewardCents,
      ) ||
      !transaction.postings.some(
        (posting) =>
          posting.accountId === "account.external.world" &&
          posting.deltaCents === -completion.rewardCents,
      ) ||
      completedIds.has(completion.objectiveId) ||
      !Number.isSafeInteger(completion.completedMinute) ||
      completion.completedMinute < 0 ||
      completion.completedMinute > state.clockMinute ||
      completion.rewardCents !== objective.rewardCents ||
      (previous && !completedIds.has(previous.id))
    )
      return false;
    completedIds.add(completion.objectiveId);
  }
  const achievementIds = new Set<string>();
  for (const achievement of campaign.achievements) {
    if (
      !ACHIEVEMENT_DEFINITIONS.some(
        (entry) => entry.id === achievement.achievementId,
      ) ||
      achievementIds.has(achievement.achievementId) ||
      !Number.isSafeInteger(achievement.unlockedMinute) ||
      achievement.unlockedMinute < 0 ||
      achievement.unlockedMinute > state.clockMinute
    )
      return false;
    achievementIds.add(achievement.achievementId);
  }
  const completedArcSteps = new Set<string>();
  for (const completion of campaign.contactArcSteps) {
    const arc = CONTACT_ARCS.find((entry) => entry.id === completion.arcId);
    const stepIndex =
      arc?.steps.findIndex((step) => step.id === completion.stepId) ?? -1;
    const previousStep = stepIndex > 0 ? arc?.steps[stepIndex - 1] : undefined;
    const key = `${completion.arcId}:${completion.stepId}`;
    if (
      !arc ||
      stepIndex < 0 ||
      completedArcSteps.has(key) ||
      !Number.isSafeInteger(completion.completedMinute) ||
      completion.completedMinute < 0 ||
      completion.completedMinute > state.clockMinute ||
      (previousStep &&
        !completedArcSteps.has(`${completion.arcId}:${previousStep.id}`))
    )
      return false;
    completedArcSteps.add(key);
  }
  return Object.entries(campaign.influenceSinceMinute).every(
    ([districtId, minute]) =>
      DISTRICT_DEFINITIONS.some((district) => district.id === districtId) &&
      Number.isSafeInteger(minute) &&
      minute >= 0 &&
      minute <= state.clockMinute,
  );
}

export function getCampaignDashboardData(
  state: GameState,
): CampaignDashboardData {
  const completionById = new Map(
    state.campaignState.completions.map((entry) => [entry.objectiveId, entry]),
  );
  const achievementById = new Map(
    state.campaignState.achievements.map((entry) => [
      entry.achievementId,
      entry.unlockedMinute,
    ]),
  );
  const completedArcSteps = new Set(
    state.campaignState.contactArcSteps.map(
      (entry) => `${entry.arcId}:${entry.stepId}`,
    ),
  );
  const chapters = CAMPAIGN_OBJECTIVES.map((objective) => {
    const completion = completionById.get(objective.id) ?? null;
    const previous = CAMPAIGN_OBJECTIVES.find(
      (entry) => entry.chapter === objective.chapter - 1,
    );
    return {
      id: objective.id,
      chapter: objective.chapter,
      title: objective.title,
      summary: objective.summary,
      completion,
      available: !previous || completionById.has(previous.id),
      paths: objective.paths.map((path) => {
        const requirementsMet = path.requirements.filter((predicate) =>
          campaignPredicateSatisfied(state, predicate),
        ).length;
        return {
          id: path.id,
          label: path.label,
          complete: requirementsMet === path.requirements.length,
          requirementsMet,
          requirementCount: path.requirements.length,
        };
      }),
    };
  });
  const activeChapterId =
    chapters.find((chapter) => !chapter.completion)?.id ?? null;
  return {
    chapters,
    achievements: ACHIEVEMENT_DEFINITIONS.map((definition) => ({
      id: definition.id,
      title: definition.title,
      description: definition.description,
      unlockedMinute: achievementById.get(definition.id) ?? null,
    })),
    contactArcs: CONTACT_ARCS.map((arc) => {
      const steps = arc.steps.map((step) => ({
        id: step.id,
        title: step.title,
        complete: completedArcSteps.has(`${arc.id}:${step.id}`),
      }));
      return {
        id: arc.id,
        title: arc.title,
        contactKnown: state.personal.contacts.some(
          (contact) => contact.id === arc.contactId,
        ),
        completedSteps: steps.filter((step) => step.complete).length,
        stepCount: steps.length,
        steps,
      };
    }),
    capabilities: [
      {
        id: "transport",
        title: "Vehicle operations",
        available: state.personal.vehicles.length > 0,
        detail:
          state.personal.vehicles.length > 0
            ? `${state.personal.vehicles.length} vehicle${state.personal.vehicles.length === 1 ? "" : "s"} registered`
            : "Acquire a vehicle to unlock transport-restricted work.",
      },
      {
        id: "business",
        title: "Business trading",
        available: state.businessState.businesses.some(
          (business) => business.status === "active",
        ),
        detail: `${state.businessState.businesses.filter((business) => business.status === "active").length} active business operations`,
      },
      {
        id: "management",
        title: "Delegated management",
        available: campaignPredicateSatisfied(state, {
          kind: "managed_businesses",
          count: 1,
        }),
        detail: "Requires an assigned manager and an enabled policy.",
      },
      {
        id: "faction",
        title: "Faction authority",
        available: !!playerMembership(state),
        detail: playerMembership(state)
          ? `Active rank: ${playerMembership(state)!.rank}`
          : "Join a faction or establish an organisation.",
      },
      {
        id: "district-influence",
        title: "District influence",
        available: campaignPredicateSatisfied(state, {
          kind: "district_share",
          minimumPercent: 25,
        }),
        detail:
          "Influence is calculated from territory holdings and assignments.",
      },
    ],
    activeChapterId,
    sandboxOpen: completionById.has("chapter.legacy"),
  };
}

export function getCityRankings(state: GameState): CityRankingRow[] {
  const playerMember = state.organizationState.members.find(
    (member) =>
      member.personId === state.playerId && member.status === "active",
  );
  const playerEntityId = playerMember?.organizationId ?? state.playerId;
  const organizationName = new Map(
    state.organizationState.organizations.map((organization) => [
      organization.organizationId,
      organization.name,
    ]),
  );
  const ids = new Set<string>([
    playerEntityId,
    ...state.organizationState.organizations
      .filter((organization) => organization.status === "active")
      .map((organization) => organization.organizationId),
    ...state.territoryState.minorFactions
      .filter((faction) => faction.status === "active")
      .map((faction) => faction.organizationId),
  ]);
  const rows = [...ids].map((organizationId) => {
    const isPlayer = organizationId === playerEntityId;
    const properties = state.realEstate.properties.filter(
      (property) => property.ownerId === organizationId,
    );
    const businesses = state.businessState.businesses.filter(
      (business) =>
        business.ownerId === organizationId && business.status === "active",
    );
    const vehicleValue = isPlayer
      ? state.personal.vehicles.reduce((sum, vehicle) => {
          const definition = VEHICLE_DEFINITIONS.find(
            (entry) => entry.id === vehicle.definitionId,
          );
          return sum + (definition?.purchasePriceCents ?? 0);
        }, 0)
      : 0;
    const cash = isPlayer
      ? (state.accounts["account.player.cash"]?.balanceCents ?? 0)
      : 0;
    const visibleValue = safeCentsSum([
      ...properties.map((property) => property.bookValueCents),
      businesses.length * CAMPAIGN_BUSINESS_VALUE_ESTIMATE_CENTS,
      vehicleValue,
      cash,
    ]);
    const band =
      CAMPAIGN_ESTIMATED_WEALTH_BANDS.find(
        (entry) => visibleValue < entry.maximumCents,
      )?.label ?? "Major";
    const influencePercent = DISTRICT_DEFINITIONS.reduce(
      (sum, district) =>
        sum +
        (state.territoryState.districtInfluence[district.id]?.shares[
          isPlayer ? playerInfluenceId(state) : organizationId
        ] ?? 0),
      0,
    );
    const fallbackName = state.territoryState.minorFactions.find(
      (faction) => faction.organizationId === organizationId,
    )?.name;
    return {
      organizationId,
      name: isPlayer
        ? playerMember
          ? `Your organisation · ${organizationName.get(organizationId) ?? "Independent"}`
          : "You · Independent"
        : (organizationName.get(organizationId) ??
          fallbackName ??
          "Local group"),
      isPlayer,
      estimatedWealth: `Estimated ${band.toLowerCase()}`,
      wealthScore: wealthBandIndex(band),
      holdings: properties.length + businesses.length,
      influencePercent,
    };
  });
  const wealthRanks = rankRows(rows, (row) => row.wealthScore);
  const holdingsRanks = rankRows(rows, (row) => row.holdings);
  const influenceRanks = rankRows(rows, (row) => row.influencePercent);
  return rows
    .map((row) => ({
      organizationId: row.organizationId,
      name: row.name,
      isPlayer: row.isPlayer,
      estimatedWealth: row.estimatedWealth,
      wealthRank: wealthRanks.get(row.organizationId)!,
      holdings: row.holdings,
      holdingsRank: holdingsRanks.get(row.organizationId)!,
      influencePercent: row.influencePercent,
      influenceRank: influenceRanks.get(row.organizationId)!,
    }))
    .sort(
      (a, b) =>
        a.wealthRank - b.wealthRank ||
        compareIds(a.organizationId, b.organizationId),
    );
}

function rankRows(
  rows: RankingDraft[],
  value: (row: RankingDraft) => number,
): Map<string, number> {
  const ordered = [...rows].sort((a, b) =>
    value(a) === value(b)
      ? compareIds(a.organizationId, b.organizationId)
      : value(a) > value(b)
        ? -1
        : 1,
  );
  const ranks = new Map<string, number>();
  let lastValue: number | undefined;
  let currentRank = 0;
  ordered.forEach((row, index) => {
    const currentValue = value(row);
    if (lastValue !== currentValue) currentRank = index + 1;
    ranks.set(row.organizationId, currentRank);
    lastValue = currentValue;
  });
  return ranks;
}

function wealthBandIndex(band: string): number {
  return CAMPAIGN_ESTIMATED_WEALTH_BANDS.findIndex(
    (entry) => entry.label === band,
  );
}

export function campaignPredicateSatisfied(
  state: GameState,
  predicate: CampaignPredicate,
): boolean {
  const activeMember = playerMembership(state);
  const businesses = state.businessState.businesses.filter(
    (business) => business.status === "active",
  );
  const activeEmployees = state.workforceState.employees.filter(
    (employee) => employee.status === "active",
  );
  switch (predicate.kind) {
    case "lifetime_income":
      return state.campaignState.lifetimeIncomeCents >= predicate.amountCents;
    case "contact_count":
      return state.personal.contacts.length >= predicate.count;
    case "transport_or_property":
      return (
        state.personal.vehicles.length > 0 ||
        state.realEstate.properties.some(
          (property) => property.ownerId === state.playerId,
        ) ||
        state.realEstate.leases.some(
          (lease) =>
            lease.tenantId === state.playerId && lease.status === "active",
        )
      );
    case "completed_jobs":
      return (
        state.personal.operations.filter(
          (operation) => operation.status === "completed",
        ).length >= predicate.count
      );
    case "active_business_revenue":
      return (
        businesses.reduce((sum, business) => sum + business.revenueCents, 0) >=
        predicate.amountCents
      );
    case "membership_rank":
      return (
        !!activeMember &&
        ORGANIZATION_RANKS.indexOf(activeMember.rank) >=
          ORGANIZATION_RANKS.indexOf(predicate.minimum)
      );
    case "organization_members":
      return (
        !!activeMember &&
        state.organizationState.members.filter(
          (member) =>
            member.organizationId === activeMember.organizationId &&
            member.status === "active",
        ).length >= predicate.count
      );
    case "street_reputation":
      return state.personal.streetReputation >= predicate.minimum;
    case "active_employees":
      return activeEmployees.length >= predicate.count;
    case "active_businesses":
      return businesses.length >= predicate.count;
    case "managed_businesses":
      return (
        state.managementState.policies.filter(
          (policy) =>
            policy.enabled &&
            businesses.some(
              (business) => business.businessId === policy.businessId,
            ) &&
            activeEmployees.some(
              (employee) =>
                employee.employeeId === policy.managerEmployeeId &&
                employee.assignedBusinessId === policy.businessId &&
                ["supervisor", "business_manager", "division_manager"].includes(
                  employee.role,
                ),
            ),
        ).length >= predicate.count
      );
    case "district_share":
      return maxPlayerDistrictShare(state) >= predicate.minimumPercent;
    case "sustained_district_share":
      return Object.entries(state.campaignState.influenceSinceMinute).some(
        ([districtId, startMinute]) =>
          (state.territoryState.districtInfluence[districtId]?.shares[
            playerInfluenceId(state)
          ] ?? 0) >= predicate.minimumPercent &&
          state.clockMinute - startMinute >= predicate.days * DAY_MINUTES,
      );
    case "profitable_businesses":
      return (
        businesses.filter(
          (business) =>
            business.revenueCents -
              business.costOfGoodsCents -
              business.operatingCostCents >
            0,
        ).length >= predicate.count
      );
    case "elapsed_days":
      return state.clockMinute >= predicate.days * DAY_MINUTES;
    case "objective_complete":
      return state.campaignState.completions.some(
        (completion) => completion.objectiveId === predicate.objectiveId,
      );
  }
}

function incomeSinceCursor(state: GameState): number {
  const retainedCursor = Math.max(
    0,
    state.campaignState.journalCursor -
      state.journalArchive.archivedTransactionCount,
  );
  return safeCentsSum(
    state.journal
      .slice(retainedCursor)
      .filter((transaction) => LIFETIME_INCOME_CAUSES.has(transaction.cause))
      .flatMap((transaction) =>
        transaction.postings
          .filter(
            (posting) =>
              posting.accountId === "account.player.cash" &&
              posting.deltaCents > 0,
          )
          .map((posting) => posting.deltaCents),
      ),
  );
}

function safeCentsSum(values: number[]): number {
  return values.reduce((sum, value) => {
    if (sum >= Number.MAX_SAFE_INTEGER - value) return Number.MAX_SAFE_INTEGER;
    return sum + value;
  }, 0);
}

function playerMembership(state: GameState) {
  return state.organizationState.members.find(
    (member) =>
      member.personId === state.playerId && member.status === "active",
  );
}

function playerInfluenceId(state: GameState): string {
  return playerMembership(state)?.organizationId ?? "independent";
}

function maxPlayerDistrictShare(state: GameState): number {
  const ownerId = playerInfluenceId(state);
  return Math.max(
    0,
    ...Object.values(state.territoryState.districtInfluence).map(
      (district) => district.shares[ownerId] ?? 0,
    ),
  );
}

function updateInfluenceSince(
  state: GameState,
  current: Record<string, number>,
): Record<string, number> {
  const next: Record<string, number> = {};
  const ownerId = playerInfluenceId(state);
  for (const district of DISTRICT_DEFINITIONS) {
    const share =
      state.territoryState.districtInfluence[district.id]?.shares[ownerId] ?? 0;
    if (share >= INFLUENCE_SUSTAIN_SHARE_PERCENT)
      next[district.id] = current[district.id] ?? state.clockMinute;
  }
  return next;
}

function contactArcStepSatisfied(
  state: GameState,
  predicate: ContactArcPredicate,
): boolean {
  switch (predicate.kind) {
    case "contact":
      return state.personal.contacts.some(
        (contact) => contact.id === predicate.contactId,
      );
    case "completed_job":
      return state.personal.operations.some(
        (operation) =>
          operation.jobDefinitionId === predicate.jobId &&
          operation.status === "completed",
      );
    case "owns_vehicle":
      return state.personal.vehicles.length > 0;
    case "completed_supply_run":
      return state.workforceState.operations.some(
        (operation) => operation.status === "completed",
      );
    case "active_business_revenue":
      return state.businessState.businesses.some(
        (business) => business.status === "active" && business.revenueCents > 0,
      );
  }
}

export function validateCampaignRuntimeContent(): string[] {
  return validateCampaignContent();
}

function taskId(nextId: number): string {
  return `task-${nextId.toString().padStart(6, "0")}`;
}

function compareIds(first: string, second: string): number {
  return first < second ? -1 : first > second ? 1 : 0;
}

function failure<T = never>(
  code: "INVALID_OPERATION" | "INVALID_TASK" | "OVERFLOW",
  message: string,
): Result<T> {
  return { ok: false, error: { code, message } };
}
