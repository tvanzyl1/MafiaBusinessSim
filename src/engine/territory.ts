import { DISTRICT_DEFINITIONS, PROPERTY_DEFINITIONS } from "../content/city";
import { ORGANIZATION_DEFINITIONS } from "../content/organizations";
import {
  DISTRICT_CONTESTED_SHARE_PERCENT,
  DISTRICT_DOMINANCE_LEAD_PERCENT,
  DISTRICT_DOMINANCE_SHARE_PERCENT,
  DISTRICT_INFLUENCE_DAILY_DECAY_BPS,
  DISTRICT_POPULATION_CAP_UNITS,
  DISTRICT_POPULATION_INITIAL_UNITS,
  MAX_MINOR_FACTIONS,
  MINOR_FACTION_DAILY_UPKEEP_CENTS,
  MINOR_FACTION_DEFINITIONS,
  MINOR_FACTION_EMERGENCE_CHANCE_BPS,
  MINOR_FACTION_EMERGENCE_INTERVAL_MINUTES,
  MINOR_FACTION_STARTING_CAPITAL_CENTS,
  INITIAL_FACTION_RELATIONSHIPS,
  TERRITORY_UPDATE_INTERVAL_MINUTES,
} from "../content/territory";
import { MAX_NEWS_HISTORY } from "../content/events";
import { nextUint32 } from "./rng";
import { recordLedgerTransaction } from "./ledger";
import type {
  FactionRelationship,
  GameState,
  MinorFactionRuntime,
  Result,
  TerritoryState,
  TerritoryUpdateTask,
} from "./types";

const INDEPENDENT_ID = "independent";

export function createInitialTerritoryState(state: GameState): TerritoryState {
  const influence = Object.fromEntries(
    DISTRICT_DEFINITIONS.map((district) => [
      district.id,
      computeDistrictInfluence(state, district.id, {}),
    ]),
  );
  return {
    nextUpdateMinute: state.clockMinute + TERRITORY_UPDATE_INTERVAL_MINUTES,
    nextMinorEmergenceMinute:
      state.clockMinute + MINOR_FACTION_EMERGENCE_INTERVAL_MINUTES,
    minorFactions: [],
    factionRelationships: initialRelationships(),
    districtInfluence: influence,
    districtPopulationUnits: Object.fromEntries(
      DISTRICT_DEFINITIONS.map((district) => [
        district.id,
        DISTRICT_POPULATION_INITIAL_UNITS,
      ]),
    ),
    developmentProjects: [],
  };
}

export function initializeTerritory(state: GameState): Result<GameState> {
  const accounts = { ...state.accounts };
  for (const accountId of [
    "account.asset.development_escrow",
    "account.external.minor_faction_capital",
    "account.expense.minor_faction_upkeep",
    ...MINOR_FACTION_DEFINITIONS.map((definition) =>
      minorTreasuryId(definition.id),
    ),
  ])
    accounts[accountId] ??= {
      id: accountId,
      currency: "USD",
      balanceCents: 0,
    };
  const prepared = { ...state, accounts };
  const territoryState = createInitialTerritoryState(prepared);
  const task: TerritoryUpdateTask = {
    id: taskId(prepared.nextId),
    dueMinute: territoryState.nextUpdateMinute,
    phase: 5,
    kind: "territory_update",
  };
  return {
    ok: true,
    value: {
      ...prepared,
      stateVersion: 9,
      nextId: prepared.nextId + 1,
      territoryState,
      scheduledTasks: [...prepared.scheduledTasks, task],
    },
  };
}

export function settleTerritoryUpdateTask(
  initialState: GameState,
  task: TerritoryUpdateTask,
): Result<GameState> {
  if (
    task.dueMinute !== initialState.territoryState.nextUpdateMinute ||
    task.dueMinute < initialState.clockMinute
  )
    return failure("INVALID_TASK", "Territory update task is stale.");

  let state = initialState;
  let territoryState = state.territoryState;
  const news: Array<{ headline: string; body: string }> = [];
  for (const minor of territoryState.minorFactions) {
    if (minor.status !== "active") continue;
    const treasury = state.accounts[minor.treasuryAccountId];
    if (!treasury)
      return failure("INVALID_ACCOUNT", "Minor faction treasury is missing.");
    if (treasury.balanceCents >= 2 * MINOR_FACTION_DAILY_UPKEEP_CENTS) {
      const paid = recordLedgerTransaction(state, {
        requestId: `territory:upkeep:${minor.organizationId}:${task.dueMinute}`,
        minute: task.dueMinute,
        cause: "minor_faction_upkeep",
        postings: [
          {
            accountId: minor.treasuryAccountId,
            deltaCents: -MINOR_FACTION_DAILY_UPKEEP_CENTS,
          },
          {
            accountId: "account.expense.minor_faction_upkeep",
            deltaCents: MINOR_FACTION_DAILY_UPKEEP_CENTS,
          },
        ],
      });
      if (!paid.ok) return paid;
      state = paid.value;
      continue;
    }
    const remaining = treasury.balanceCents;
    if (remaining > 0) {
      const closed = recordLedgerTransaction(state, {
        requestId: `territory:collapse:${minor.organizationId}:${task.dueMinute}`,
        minute: task.dueMinute,
        cause: "minor_faction_collapse",
        postings: [
          { accountId: minor.treasuryAccountId, deltaCents: -remaining },
          {
            accountId: "account.external.minor_faction_capital",
            deltaCents: remaining,
          },
        ],
      });
      if (!closed.ok) return closed;
      state = closed.value;
    }
    territoryState = {
      ...territoryState,
      minorFactions: territoryState.minorFactions.map((entry) =>
        entry.organizationId === minor.organizationId
          ? { ...entry, status: "collapsed" }
          : entry,
      ),
    };
    news.push({
      headline: `${minor.name} suspends local operations`,
      body: "The group exhausted its recorded operating funds. Remaining capital returned to the city market.",
    });
  }

  let rng = state.rng;
  let nextMinorEmergenceMinute = territoryState.nextMinorEmergenceMinute;
  if (task.dueMinute >= nextMinorEmergenceMinute) {
    const chanceRoll = nextUint32(rng);
    rng = chanceRoll.rng;
    const eligible = MINOR_FACTION_DEFINITIONS.filter(
      (definition) =>
        !territoryState.minorFactions.some(
          (minor) => minor.organizationId === definition.id,
        ),
    );
    if (
      eligible.length > 0 &&
      territoryState.minorFactions.length < MAX_MINOR_FACTIONS &&
      chanceRoll.value % 10_000 < MINOR_FACTION_EMERGENCE_CHANCE_BPS
    ) {
      const selection = nextUint32(rng);
      rng = selection.rng;
      const definition = eligible[selection.value % eligible.length]!;
      const minor: MinorFactionRuntime = {
        organizationId: definition.id,
        name: definition.name,
        districtId: definition.districtId,
        emergedMinute: task.dueMinute,
        status: "active",
        treasuryAccountId: minorTreasuryId(definition.id),
      };
      const capitalized = recordLedgerTransaction(state, {
        requestId: `territory:emerge:${minor.organizationId}`,
        minute: task.dueMinute,
        cause: "minor_faction_capitalization",
        postings: [
          {
            accountId: minor.treasuryAccountId,
            deltaCents: MINOR_FACTION_STARTING_CAPITAL_CENTS,
          },
          {
            accountId: "account.external.minor_faction_capital",
            deltaCents: -MINOR_FACTION_STARTING_CAPITAL_CENTS,
          },
        ],
      });
      if (!capitalized.ok) return capitalized;
      state = capitalized.value;
      territoryState = {
        ...territoryState,
        minorFactions: [...territoryState.minorFactions, minor],
        factionRelationships: addMinorFactionRelationships(
          territoryState.factionRelationships,
          minor.organizationId,
          rng.state,
        ),
      };
      news.push({
        headline: `${minor.name} emerges in ${districtName(minor.districtId)}`,
        body: "A small local group has organized around a bounded, ledger-funded operating reserve.",
      });
    }
    nextMinorEmergenceMinute += MINOR_FACTION_EMERGENCE_INTERVAL_MINUTES;
  }

  const relationships = updateFactionRelationships(
    territoryState.factionRelationships,
    territoryState.districtInfluence,
  );
  const interim: GameState = {
    ...state,
    rng,
    territoryState: {
      ...territoryState,
      nextUpdateMinute: task.dueMinute + TERRITORY_UPDATE_INTERVAL_MINUTES,
      nextMinorEmergenceMinute,
      factionRelationships: relationships,
    },
  };
  const districtInfluence = Object.fromEntries(
    DISTRICT_DEFINITIONS.map((district) => [
      district.id,
      computeDistrictInfluence(
        interim,
        district.id,
        territoryState.districtInfluence[district.id]?.scores ?? {},
      ),
    ]),
  );
  territoryState = { ...interim.territoryState, districtInfluence };
  for (const relation of relationships) {
    const before = initialState.territoryState.factionRelationships.find(
      (entry) =>
        entry.firstOrganizationId === relation.firstOrganizationId &&
        entry.secondOrganizationId === relation.secondOrganizationId,
    );
    if (before && before.state !== relation.state)
      news.push({
        headline:
          relation.state === "allied"
            ? "Faction pact reported"
            : relation.state === "dispute"
              ? "Faction dispute escalates"
              : "Faction relations cool",
        body: `${organizationName(interim, relation.firstOrganizationId)} and ${organizationName(interim, relation.secondOrganizationId)} are now ${relation.state}.`,
      });
  }
  state = { ...interim, territoryState };
  if (news.length) state = appendTerritoryNews(state, news, task.dueMinute);
  const nextTask: TerritoryUpdateTask = {
    id: taskId(state.nextId),
    dueMinute: territoryState.nextUpdateMinute,
    phase: 5,
    kind: "territory_update",
  };
  return {
    ok: true,
    value: {
      ...state,
      revision: initialState.revision,
      nextId: state.nextId + 1,
      scheduledTasks: [
        ...state.scheduledTasks.filter((entry) => entry.id !== task.id),
        nextTask,
      ],
    },
  };
}

export function validateTerritoryState(state: GameState): boolean {
  const territory = state.territoryState;
  if (
    !territory ||
    !Number.isSafeInteger(territory.nextUpdateMinute) ||
    territory.nextUpdateMinute <= state.clockMinute ||
    !Number.isSafeInteger(territory.nextMinorEmergenceMinute) ||
    territory.nextMinorEmergenceMinute <= state.clockMinute ||
    territory.minorFactions.length > MAX_MINOR_FACTIONS ||
    new Set(territory.minorFactions.map((minor) => minor.organizationId))
      .size !== territory.minorFactions.length ||
    new Set(territory.developmentProjects.map((project) => project.propertyId))
      .size !== territory.developmentProjects.length
  )
    return false;
  const majorIds = ORGANIZATION_DEFINITIONS.map(
    (definition) => definition.organizationId,
  );
  const factionIds = [
    ...majorIds,
    ...territory.minorFactions.map((minor) => minor.organizationId),
  ].sort(compareIds);
  const expectedRelationshipCount =
    (factionIds.length * (factionIds.length - 1)) / 2;
  const relationshipKeys = new Set<string>();
  for (const relationship of territory.factionRelationships) {
    const key = relationKey(
      relationship.firstOrganizationId,
      relationship.secondOrganizationId,
    );
    if (
      relationshipKeys.has(key) ||
      !factionIds.includes(relationship.firstOrganizationId) ||
      !factionIds.includes(relationship.secondOrganizationId) ||
      relationship.firstOrganizationId >= relationship.secondOrganizationId ||
      !Number.isSafeInteger(relationship.score) ||
      relationship.score < -100 ||
      relationship.score > 100 ||
      relationship.state !== relationshipStatus(relationship.score)
    )
      return false;
    relationshipKeys.add(key);
  }
  if (relationshipKeys.size !== expectedRelationshipCount) return false;
  if (
    DISTRICT_DEFINITIONS.some((district) => {
      const influence = territory.districtInfluence[district.id];
      const population = territory.districtPopulationUnits[district.id];
      if (
        !influence ||
        population === undefined ||
        !Number.isSafeInteger(population) ||
        population < 0 ||
        population > DISTRICT_POPULATION_CAP_UNITS ||
        Object.values(influence.shares).reduce(
          (sum, share) => sum + share,
          0,
        ) !== 100 ||
        Object.entries(influence.scores).some(
          ([id, score]) =>
            (id !== INDEPENDENT_ID && !factionIds.includes(id)) ||
            !Number.isSafeInteger(score) ||
            score < 0,
        ) ||
        Object.entries(influence.shares).some(
          ([id, share]) =>
            (id !== INDEPENDENT_ID && !factionIds.includes(id)) ||
            !Number.isSafeInteger(share) ||
            share < 0 ||
            share > 100,
        )
      )
        return true;
      const rankings = rankShares(influence.shares);
      const first = rankings[0];
      const second = rankings[1];
      const dominant =
        first &&
        first.share >= DISTRICT_DOMINANCE_SHARE_PERCENT &&
        first.share - (second?.share ?? 0) >= DISTRICT_DOMINANCE_LEAD_PERCENT
          ? first.id
          : null;
      const contested =
        !!second &&
        first!.share >= DISTRICT_CONTESTED_SHARE_PERCENT &&
        second.share >= DISTRICT_CONTESTED_SHARE_PERCENT &&
        first!.share - second.share < DISTRICT_DOMINANCE_LEAD_PERCENT;
      return (
        influence.dominantOrganizationId !== dominant ||
        influence.contested !== contested
      );
    })
  )
    return false;
  if (
    territory.minorFactions.some((minor) => {
      const account = state.accounts[minor.treasuryAccountId];
      return (
        !MINOR_FACTION_DEFINITIONS.some(
          (definition) =>
            definition.id === minor.organizationId &&
            definition.name === minor.name &&
            definition.districtId === minor.districtId,
        ) ||
        minor.treasuryAccountId !== minorTreasuryId(minor.organizationId) ||
        !account ||
        account.balanceCents < 0 ||
        !Number.isSafeInteger(minor.emergedMinute) ||
        minor.emergedMinute < 0 ||
        minor.emergedMinute > state.clockMinute ||
        !["active", "collapsed"].includes(minor.status)
      );
    })
  )
    return false;
  const activeDevelopmentCosts = territory.developmentProjects
    .filter((project) => project.status === "building")
    .reduce((sum, project) => sum + project.costCents, 0);
  if (
    !Number.isSafeInteger(activeDevelopmentCosts) ||
    activeDevelopmentCosts !==
      state.accounts["account.asset.development_escrow"]?.balanceCents ||
    territory.developmentProjects.some((project) => {
      const property = state.realEstate.properties.find(
        (entry) => entry.propertyId === project.propertyId,
      );
      const buildingTaskCount = state.scheduledTasks.filter(
        (task) =>
          task.kind === "development_completion" &&
          task.propertyId === project.propertyId,
      ).length;
      return (
        !property ||
        !isDevelopmentProperty(project.propertyId) ||
        !["building", "completed"].includes(project.status) ||
        !Number.isSafeInteger(project.costCents) ||
        project.costCents <= 0 ||
        !Number.isSafeInteger(project.startedMinute) ||
        project.startedMinute < 0 ||
        !Number.isSafeInteger(project.dueMinute) ||
        project.dueMinute <= project.startedMinute ||
        (project.status === "building" &&
          (project.ownerId !== property.ownerId ||
            project.ownerId !== state.playerId ||
            property.developedTypeId !== null ||
            property.forSale ||
            property.forLease ||
            state.realEstate.leases.some(
              (lease) =>
                lease.propertyId === project.propertyId &&
                lease.status === "active",
            ) ||
            state.businessState.businesses.some(
              (business) =>
                business.propertyId === project.propertyId &&
                business.status === "active",
            ) ||
            buildingTaskCount !== 1)) ||
        (project.status === "completed" &&
          (property.developedTypeId !== "property-type.commercial" ||
            project.settlementId === null ||
            buildingTaskCount !== 0))
      );
    }) ||
    state.scheduledTasks.filter((task) => task.kind === "territory_update")
      .length !== 1 ||
    state.scheduledTasks.filter((task) => task.kind === "territory_update")[0]
      ?.dueMinute !== territory.nextUpdateMinute
  )
    return false;
  return true;
}

export function hasFactionDisputeInDistrict(
  state: GameState,
  districtId: string,
): boolean {
  const shares = state.territoryState.districtInfluence[districtId]?.shares;
  if (!shares) return false;
  const present = Object.entries(shares)
    .filter(([id, share]) => id !== INDEPENDENT_ID && share >= 20)
    .map(([id]) => id);
  return state.territoryState.factionRelationships.some(
    (relationship) =>
      relationship.state === "dispute" &&
      present.includes(relationship.firstOrganizationId) &&
      present.includes(relationship.secondOrganizationId),
  );
}

export function isDevelopmentProperty(propertyId: string): boolean {
  return PROPERTY_DEFINITIONS.some(
    (property) =>
      property.id === propertyId &&
      property.propertyTypeId === "property-type.development-site",
  );
}

function computeDistrictInfluence(
  state: GameState,
  districtId: string,
  previousScores: Record<string, number>,
) {
  const activeIds = activeFactionIds(state);
  const scores = Object.fromEntries(
    [...activeIds, INDEPENDENT_ID].map((id) => [
      id,
      Math.floor(
        ((previousScores[id] ?? (id === INDEPENDENT_ID ? 1_000 : 0)) *
          DISTRICT_INFLUENCE_DAILY_DECAY_BPS) /
          10_000,
      ),
    ]),
  ) as Record<string, number>;
  scores[INDEPENDENT_ID] = Math.max(scores[INDEPENDENT_ID] ?? 0, 1_000);
  for (const property of state.realEstate.properties) {
    const definition = PROPERTY_DEFINITIONS.find(
      (entry) => entry.id === property.propertyId,
    );
    if (!definition || definition.districtId !== districtId) continue;
    if (activeIds.includes(property.ownerId))
      scores[property.ownerId] = (scores[property.ownerId] ?? 0) + 300;
    else if (property.ownerId === state.playerId)
      scores[INDEPENDENT_ID] = (scores[INDEPENDENT_ID] ?? 0) + 300;
  }
  for (const business of state.businessState.businesses) {
    if (business.status !== "active") continue;
    const definition = PROPERTY_DEFINITIONS.find(
      (entry) => entry.id === business.propertyId,
    );
    if (!definition || definition.districtId !== districtId) continue;
    const owner = activeIds.includes(business.ownerId)
      ? business.ownerId
      : business.ownerId === state.playerId
        ? INDEPENDENT_ID
        : null;
    if (owner)
      scores[owner] =
        (scores[owner] ?? 0) + 800 + Math.min(2_000, business.customersServed);
  }
  for (const member of state.organizationState.members) {
    if (member.status !== "active" || member.assignedDistrictId !== districtId)
      continue;
    if (activeIds.includes(member.organizationId))
      scores[member.organizationId] =
        (scores[member.organizationId] ?? 0) + 100;
  }
  for (const minor of state.territoryState?.minorFactions ?? []) {
    if (minor.status === "active" && minor.districtId === districtId)
      scores[minor.organizationId] = (scores[minor.organizationId] ?? 0) + 500;
  }
  const total = Object.values(scores).reduce((sum, score) => sum + score, 0);
  const shares = normalizeShares(scores, total);
  const rankings = rankShares(shares);
  const first = rankings[0]!;
  const second = rankings[1];
  const dominantOrganizationId =
    first.share >= DISTRICT_DOMINANCE_SHARE_PERCENT &&
    first.share - (second?.share ?? 0) >= DISTRICT_DOMINANCE_LEAD_PERCENT
      ? first.id
      : null;
  return {
    scores,
    shares,
    dominantOrganizationId,
    contested:
      !!second &&
      first.share >= DISTRICT_CONTESTED_SHARE_PERCENT &&
      second.share >= DISTRICT_CONTESTED_SHARE_PERCENT &&
      first.share - second.share < DISTRICT_DOMINANCE_LEAD_PERCENT,
  };
}

function normalizeShares(
  scores: Record<string, number>,
  total: number,
): Record<string, number> {
  if (total <= 0) return { [INDEPENDENT_ID]: 100 };
  const rows = Object.entries(scores).map(([id, score]) => ({
    id,
    share: Math.floor((score * 100) / total),
    remainder: (score * 100) % total,
  }));
  let remaining = 100 - rows.reduce((sum, row) => sum + row.share, 0);
  rows.sort((a, b) => b.remainder - a.remainder || compareIds(a.id, b.id));
  for (let index = 0; remaining > 0; index += 1, remaining -= 1)
    rows[index % rows.length]!.share += 1;
  return Object.fromEntries(rows.map(({ id, share }) => [id, share]));
}

function rankShares(shares: Record<string, number>) {
  return Object.entries(shares)
    .map(([id, share]) => ({ id, share }))
    .sort((a, b) => b.share - a.share || compareIds(a.id, b.id));
}

function initialRelationships(): FactionRelationship[] {
  return INITIAL_FACTION_RELATIONSHIPS.map(([first, second, score]) => {
    const ordered = [first, second].sort(compareIds);
    const firstOrganizationId = ordered[0]!;
    const secondOrganizationId = ordered[1]!;
    return {
      firstOrganizationId,
      secondOrganizationId,
      score,
      state: relationshipStatus(score),
    };
  });
}

function addMinorFactionRelationships(
  relationships: FactionRelationship[],
  minorId: string,
  seed: number,
): FactionRelationship[] {
  const otherIds = [
    ...ORGANIZATION_DEFINITIONS.map((definition) => definition.organizationId),
    ...MINOR_FACTION_DEFINITIONS.map((definition) => definition.id).filter(
      (id) => id !== minorId,
    ),
  ].filter((id) =>
    id.startsWith("organization.minor.")
      ? relationships.some(
          (entry) =>
            entry.firstOrganizationId === id ||
            entry.secondOrganizationId === id,
        )
      : true,
  );
  const additions = otherIds.map((id, index) => {
    const ordered = [id, minorId].sort(compareIds);
    const firstOrganizationId = ordered[0]!;
    const secondOrganizationId = ordered[1]!;
    const score = ((seed >>> (index % 16)) % 41) - 20;
    return {
      firstOrganizationId,
      secondOrganizationId,
      score,
      state: relationshipStatus(score),
    } satisfies FactionRelationship;
  });
  return [...relationships, ...additions];
}

function updateFactionRelationships(
  relationships: FactionRelationship[],
  districts: TerritoryState["districtInfluence"],
): FactionRelationship[] {
  return relationships.map((relationship) => {
    let sharedDistricts = 0;
    for (const district of Object.values(districts)) {
      if (
        (district.shares[relationship.firstOrganizationId] ?? 0) >= 20 &&
        (district.shares[relationship.secondOrganizationId] ?? 0) >= 20
      )
        sharedDistricts += 1;
    }
    const score = sharedDistricts
      ? Math.max(-100, relationship.score - Math.min(2, sharedDistricts))
      : relationship.score > 0
        ? relationship.score - 1
        : relationship.score < 0
          ? relationship.score + 1
          : 0;
    return {
      ...relationship,
      score,
      state: relationshipStatus(score),
    };
  });
}

function relationshipStatus(score: number): FactionRelationship["state"] {
  return score >= 40 ? "allied" : score <= -40 ? "dispute" : "neutral";
}

function activeFactionIds(state: GameState): string[] {
  return [
    ...ORGANIZATION_DEFINITIONS.map((definition) => definition.organizationId),
    ...(state.territoryState?.minorFactions ?? [])
      .filter((minor) => minor.status === "active")
      .map((minor) => minor.organizationId),
  ].sort(compareIds);
}

function appendTerritoryNews(
  state: GameState,
  entries: Array<{ headline: string; body: string }>,
  minute: number,
): GameState {
  let nextId = state.nextId;
  const added = entries.map((entry) => ({
    newsId: `news-${(nextId++).toString().padStart(6, "0")}`,
    minute,
    ...entry,
    eventId: null,
  }));
  return {
    ...state,
    nextId,
    eventSystem: {
      ...state.eventSystem,
      news: [...state.eventSystem.news, ...added].slice(-MAX_NEWS_HISTORY),
    },
  };
}

function organizationName(state: GameState, organizationId: string): string {
  return (
    state.organizationState.organizations.find(
      (entry) => entry.organizationId === organizationId,
    )?.name ??
    state.territoryState.minorFactions.find(
      (entry) => entry.organizationId === organizationId,
    )?.name ??
    organizationId
  );
}

function districtName(districtId: string): string {
  return (
    DISTRICT_DEFINITIONS.find((entry) => entry.id === districtId)?.name ??
    districtId
  );
}

function minorTreasuryId(organizationId: string): string {
  return `account.organization.${organizationId}.treasury`;
}

function relationKey(first: string, second: string): string {
  return [first, second].sort(compareIds).join(":");
}

function taskId(number: number): string {
  return `task-${number.toString().padStart(6, "0")}`;
}

function compareIds(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function failure<T = never>(
  code: "INVALID_TASK" | "INVALID_ACCOUNT",
  message: string,
): Result<T> {
  return { ok: false, error: { code, message } };
}
