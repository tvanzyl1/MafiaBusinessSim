import { BUSINESS_DEFINITIONS } from "../content/business";
import { DISTRICT_DEFINITIONS, PROPERTY_DEFINITIONS } from "../content/city";
import { ORGANIZATION_DEFINITIONS } from "../content/organizations";
import {
  MAX_DISTRICT_DEMAND_BPS,
  MIN_DISTRICT_DEMAND_BPS,
  MAX_ASSET_PRICE_INDEX_BPS,
  MIN_ASSET_PRICE_INDEX_BPS,
  RIVAL_BUSINESS_RESTOCK_THRESHOLD_UNITS,
  RIVAL_BUSINESS_RESTOCK_UNITS,
  RIVAL_BUSINESS_WORKING_CAPITAL_CENTS,
  RIVAL_DAILY_SUPPLIER_RESTOCK_UNITS,
  RIVAL_DECISION_INTERVAL_MINUTES,
  RIVAL_MARKET_REFRESH_MINUTES,
  RIVAL_MINIMUM_TREASURY_RESERVE_CENTS,
  RIVAL_STARTING_CAPITAL_CENTS,
} from "../content/rivals";
import { PROPERTY_MARKET_DAILY_DRIFT_BPS } from "../content/propertyPortfolio";
import {
  BUSINESS_DEMAND_BPS_BY_DISTRICT,
  validateBusinessContent,
} from "../content/business";
import {
  initialSupplierStock,
  SUPPLIER_STOCK_UNITS,
} from "../content/workforce";
import { nextUint32 } from "./rng";
import { recordLedgerTransaction } from "./ledger";
import { hasAppliedRequestId } from "./workingCollections";
import { executeFactionPropertyPurchase } from "./realEstate";
import { executeFactionBusinessCommand } from "./businesses";
import {
  currentPropertyPriceCents,
  supplierPriceIndexBps,
} from "./marketPricing";
import type {
  BusinessCommand,
  GameState,
  RivalDecisionTask,
  RivalEconomyState,
  RivalFactionRuntime,
  Result,
} from "./types";

const MINUTES_PER_DAY = 1_440;

export function createInitialRivalEconomyState(): RivalEconomyState {
  const districts = Object.fromEntries(
    DISTRICT_DEFINITIONS.map((district) => [
      district.id,
      BUSINESS_DEMAND_BPS_BY_DISTRICT[district.id] ?? 10_000,
    ]),
  );
  const assetPriceIndexes = Object.fromEntries(
    DISTRICT_DEFINITIONS.map((district) => [district.id, 10_000]),
  );
  const supplierPriceIndexes = Object.fromEntries(
    Object.keys(initialSupplierStock()).map((resourceId) => [
      resourceId,
      10_000,
    ]),
  );
  return {
    factions: ORGANIZATION_DEFINITIONS.map((definition) => ({
      organizationId: definition.organizationId,
      status: "active",
      decisionCount: 0,
      lastDecisionMinute: 0,
      lastAction: "none",
      lastReason: "Awaiting first assessment.",
    })),
    nextDecisionMinute: RIVAL_DECISION_INTERVAL_MINUTES,
    nextMarketRefreshMinute: MINUTES_PER_DAY,
    districtDemandBps: districts,
    districtAssetPriceBps: assetPriceIndexes,
    supplierPriceBps: supplierPriceIndexes,
  };
}

export function initializeRivalEconomy(
  initialState: GameState,
): Result<GameState> {
  const runtime = createInitialRivalEconomyState();
  const accounts = { ...initialState.accounts };
  accounts["account.external.rival_capital"] ??= {
    id: "account.external.rival_capital",
    currency: "USD",
    balanceCents: 0,
  };
  for (const definition of ORGANIZATION_DEFINITIONS) {
    for (const accountType of [
      "business_arrears",
      "business_equipment",
      "business_inventory",
    ]) {
      const id =
        "account.organization." + definition.organizationId + "." + accountType;
      accounts[id] ??= { id, currency: "USD", balanceCents: 0 };
    }
  }
  const prepared: GameState = { ...initialState, accounts };
  const totalCapital =
    RIVAL_STARTING_CAPITAL_CENTS * ORGANIZATION_DEFINITIONS.length;
  if (!Number.isSafeInteger(totalCapital))
    return failure("OVERFLOW", "Rival opening capital exceeds safe cents.");
  const postings = ORGANIZATION_DEFINITIONS.flatMap((definition) => {
    const organization = prepared.organizationState.organizations.find(
      (entry) => entry.organizationId === definition.organizationId,
    );
    if (!organization) return [];
    return [
      {
        accountId: organization.treasuryAccountId,
        deltaCents: RIVAL_STARTING_CAPITAL_CENTS,
      },
      {
        accountId: "account.external.rival_capital",
        deltaCents: -RIVAL_STARTING_CAPITAL_CENTS,
      },
    ];
  });
  if (postings.length !== ORGANIZATION_DEFINITIONS.length * 2)
    return failure("INVALID_OPERATION", "Rival faction account was not found.");
  const capitalizationRequest = "system.rival-capitalization";
  let openedState: GameState;
  if (hasAppliedRequestId(prepared.appliedRequestIds, capitalizationRequest)) {
    openedState = prepared;
  } else {
    const opened = recordLedgerTransaction(prepared, {
      requestId: capitalizationRequest,
      minute: prepared.clockMinute,
      cause: "rival_capitalization",
      postings,
    });
    if (!opened.ok) return opened;
    openedState = opened.value;
  }
  const task: RivalDecisionTask = {
    id: taskId(openedState.nextId),
    dueMinute: runtime.nextDecisionMinute,
    phase: 4,
    kind: "rival_decision",
  };
  return {
    ok: true,
    value: {
      ...openedState,
      revision: initialState.revision,
      nextId: openedState.nextId + 1,
      rivalEconomyState: runtime,
      scheduledTasks: [...openedState.scheduledTasks, task],
    },
  };
}

export function settleRivalDecisionTask(
  initialState: GameState,
  task: RivalDecisionTask,
): Result<GameState> {
  if (
    task.dueMinute !== initialState.rivalEconomyState.nextDecisionMinute ||
    task.dueMinute < initialState.clockMinute
  )
    return failure("INVALID_TASK", "Rival decision task is stale.");
  let state = initialState;
  const factions = [...state.rivalEconomyState.factions].sort((a, b) =>
    compareIds(a.organizationId, b.organizationId),
  );
  const updates = new Map<string, RivalFactionRuntime>();
  for (const faction of factions) {
    const random = nextUint32(state.rng);
    state = { ...state, rng: random.rng };
    if (faction.status === "insolvent") {
      updates.set(faction.organizationId, {
        ...faction,
        decisionCount: faction.decisionCount + 1,
        lastDecisionMinute: task.dueMinute,
        lastAction: "insolvent",
        lastReason: "Operations remain suspended after insolvency.",
      });
      continue;
    }
    const action = assessFaction(state, faction, task.dueMinute, random.value);
    state = action.state;
    updates.set(faction.organizationId, {
      ...faction,
      status: action.insolvent ? "insolvent" : "active",
      decisionCount: faction.decisionCount + 1,
      lastDecisionMinute: task.dueMinute,
      lastAction: action.kind,
      lastReason: action.reason,
    });
  }

  let rivalEconomyState: RivalEconomyState = {
    ...state.rivalEconomyState,
    factions: state.rivalEconomyState.factions.map(
      (faction) => updates.get(faction.organizationId) ?? faction,
    ),
    nextDecisionMinute: task.dueMinute + RIVAL_DECISION_INTERVAL_MINUTES,
    nextMarketRefreshMinute: state.rivalEconomyState.nextMarketRefreshMinute,
  };
  let workforceState = state.workforceState;
  let rng = state.rng;
  let realEstate = state.realEstate;
  if (task.dueMinute >= rivalEconomyState.nextMarketRefreshMinute) {
    for (const resourceId of Object.keys(workforceState.supplierStock).sort()) {
      workforceState = {
        ...workforceState,
        supplierStock: {
          ...workforceState.supplierStock,
          [resourceId]: Math.min(
            SUPPLIER_STOCK_UNITS,
            (workforceState.supplierStock[resourceId] ?? 0) +
              RIVAL_DAILY_SUPPLIER_RESTOCK_UNITS,
          ),
        },
      };
    }
    const nextDemand = { ...rivalEconomyState.districtDemandBps };
    const nextAssetPrices = { ...rivalEconomyState.districtAssetPriceBps };
    for (const district of DISTRICT_DEFINITIONS) {
      const draw = nextUint32(rng);
      rng = draw.rng;
      const drift = (draw.value % 201) - 100;
      nextDemand[district.id] = clamp(
        (nextDemand[district.id] ?? 10_000) + drift,
        MIN_DISTRICT_DEMAND_BPS,
        MAX_DISTRICT_DEMAND_BPS,
      );
      const marketDrawValue = Math.floor(draw.value / 201);
      const marketDrift =
        (marketDrawValue % (PROPERTY_MARKET_DAILY_DRIFT_BPS * 2 + 1)) -
        PROPERTY_MARKET_DAILY_DRIFT_BPS;
      nextAssetPrices[district.id] = clamp(
        (nextAssetPrices[district.id] ?? 10_000) + marketDrift,
        MIN_ASSET_PRICE_INDEX_BPS,
        MAX_ASSET_PRICE_INDEX_BPS,
      );
    }
    const wearDay = Math.floor(task.dueMinute / MINUTES_PER_DAY);
    realEstate =
      wearDay % 7 === 0
        ? {
            ...realEstate,
            properties: realEstate.properties.map((property) =>
              property.ownerId === state.playerId
                ? {
                    ...property,
                    condition: Math.max(0, property.condition - 1),
                  }
                : property,
            ),
          }
        : state.realEstate;
    rivalEconomyState = {
      ...rivalEconomyState,
      nextMarketRefreshMinute:
        rivalEconomyState.nextMarketRefreshMinute +
        RIVAL_MARKET_REFRESH_MINUTES,
      districtDemandBps: nextDemand,
      districtAssetPriceBps: nextAssetPrices,
      supplierPriceBps: Object.fromEntries(
        Object.entries(workforceState.supplierStock).map(
          ([resourceId, stock]) => [resourceId, supplierPriceIndexBps(stock)],
        ),
      ),
    };
  }
  const nextTask: RivalDecisionTask = {
    id: taskId(state.nextId),
    dueMinute: rivalEconomyState.nextDecisionMinute,
    phase: 4,
    kind: "rival_decision",
  };
  return {
    ok: true,
    value: {
      ...state,
      revision: initialState.revision,
      rng,
      nextId: state.nextId + 1,
      rivalEconomyState,
      workforceState,
      realEstate,
      scheduledTasks: [
        ...state.scheduledTasks.filter((entry) => entry.id !== task.id),
        nextTask,
      ],
    },
  };
}

export function validateRivalEconomyState(state: GameState): boolean {
  const economy = state.rivalEconomyState;
  if (
    !economy ||
    economy.factions.length !== ORGANIZATION_DEFINITIONS.length ||
    !Number.isSafeInteger(economy.nextDecisionMinute) ||
    economy.nextDecisionMinute <= state.clockMinute ||
    !Number.isSafeInteger(economy.nextMarketRefreshMinute) ||
    economy.nextMarketRefreshMinute <= state.clockMinute ||
    new Set(economy.factions.map((faction) => faction.organizationId)).size !==
      ORGANIZATION_DEFINITIONS.length
  )
    return false;
  if (validateBusinessContent().length > 0) return false;
  const factionIds = new Set(
    ORGANIZATION_DEFINITIONS.map((definition) => definition.organizationId),
  );
  if (
    economy.factions.some(
      (faction) =>
        !factionIds.has(faction.organizationId) ||
        !["active", "insolvent"].includes(faction.status) ||
        !Number.isSafeInteger(faction.decisionCount) ||
        faction.decisionCount < 0 ||
        !Number.isSafeInteger(faction.lastDecisionMinute) ||
        faction.lastDecisionMinute < 0 ||
        faction.lastDecisionMinute > state.clockMinute ||
        ![
          "none",
          "hold",
          "buy_property",
          "establish_business",
          "restock",
          "insolvent",
        ].includes(faction.lastAction) ||
        typeof faction.lastReason !== "string" ||
        faction.lastReason.length > 180,
    )
  )
    return false;
  if (
    DISTRICT_DEFINITIONS.some(
      (district) =>
        !Number.isSafeInteger(economy.districtDemandBps[district.id]) ||
        economy.districtDemandBps[district.id]! < MIN_DISTRICT_DEMAND_BPS ||
        economy.districtDemandBps[district.id]! > MAX_DISTRICT_DEMAND_BPS ||
        !Number.isSafeInteger(economy.districtAssetPriceBps[district.id]) ||
        economy.districtAssetPriceBps[district.id]! < 8_000 ||
        economy.districtAssetPriceBps[district.id]! > 15_000,
    ) ||
    Object.entries(initialSupplierStock()).some(
      ([resourceId]) =>
        !Number.isSafeInteger(economy.supplierPriceBps[resourceId]) ||
        economy.supplierPriceBps[resourceId]! < 10_000 ||
        economy.supplierPriceBps[resourceId]! > 20_000,
    )
  )
    return false;
  return (
    state.scheduledTasks.filter(
      (task) =>
        task.kind === "rival_decision" &&
        task.dueMinute === economy.nextDecisionMinute,
    ).length === 1
  );
}

function assessFaction(
  initialState: GameState,
  faction: RivalFactionRuntime,
  minute: number,
  tieBreak: number,
): {
  state: GameState;
  kind: RivalFactionRuntime["lastAction"];
  reason: string;
  insolvent: boolean;
} {
  let state = initialState;
  const treasury = factionTreasury(state, faction.organizationId);
  if (!treasury)
    return {
      state,
      kind: "hold",
      reason: "Treasury account is unavailable.",
      insolvent: true,
    };
  const businesses = state.businessState.businesses.filter(
    (business) =>
      business.ownerId === faction.organizationId &&
      business.status === "active",
  );
  const business = businesses.sort((a, b) =>
    compareIds(a.businessId, b.businessId),
  )[0];
  if (business) {
    const cash =
      state.accounts[businessCashId(business.businessId)]?.balanceCents ?? 0;
    if (
      business.arrearsCents >= 50_000 &&
      cash <
        BUSINESS_DEFINITIONS.find(
          (entry) => entry.id === business.definitionId,
        )!.hourlyOperatingCostCents &&
      treasury.balanceCents <= RIVAL_MINIMUM_TREASURY_RESERVE_CENTS
    ) {
      const closed = runBusinessCommand(state, faction.organizationId, {
        type: "closeBusiness",
        requestId: rivalRequest(
          faction.organizationId,
          minute,
          "insolvency-close",
        ),
        businessId: business.businessId,
      });
      if (closed.ok) state = closed.value;
      return {
        state,
        kind: "insolvent",
        reason:
          "Recurring costs exceeded available working capital; operations closed.",
        insolvent: true,
      };
    }
    if (
      cash < RIVAL_BUSINESS_WORKING_CAPITAL_CENTS / 2 &&
      treasury.balanceCents > RIVAL_MINIMUM_TREASURY_RESERVE_CENTS
    ) {
      const amount = Math.min(
        RIVAL_BUSINESS_WORKING_CAPITAL_CENTS,
        treasury.balanceCents - RIVAL_MINIMUM_TREASURY_RESERVE_CENTS,
      );
      const funded = runBusinessCommand(state, faction.organizationId, {
        type: "fundBusiness",
        requestId: rivalRequest(
          faction.organizationId,
          minute,
          "working-capital",
        ),
        businessId: business.businessId,
        amountCents: amount,
      });
      if (!funded.ok)
        return {
          state,
          kind: "hold",
          reason: "Working capital is constrained.",
          insolvent: false,
        };
      state = funded.value;
    }
    const definition = BUSINESS_DEFINITIONS.find(
      (entry) => entry.id === business.definitionId,
    )!;
    const current = state.businessState.businesses.find(
      (entry) => entry.businessId === business.businessId,
    )!;
    const available =
      state.workforceState.supplierStock[definition.resourceId] ?? 0;
    const units = Math.min(
      RIVAL_BUSINESS_RESTOCK_UNITS,
      BUSINESS_STORAGE_CAPACITY_UNITS(current.definitionId) -
        current.stockUnits -
        current.inboundUnits,
      available,
    );
    if (
      current.stockUnits <= RIVAL_BUSINESS_RESTOCK_THRESHOLD_UNITS &&
      units > 0
    ) {
      const stocked = runBusinessCommand(state, faction.organizationId, {
        type: "purchaseBusinessSupply",
        requestId: rivalRequest(faction.organizationId, minute, "restock"),
        businessId: current.businessId,
        units,
      });
      if (stocked.ok) {
        state = updateSupplierPrice(stocked.value, definition.resourceId);
        return {
          state,
          kind: "restock",
          reason: "Replenished business stock from the finite supplier market.",
          insolvent: false,
        };
      }
      return {
        state,
        kind: "hold",
        reason: "Supplier stock or working capital constrained restocking.",
        insolvent: false,
      };
    }
    return {
      state,
      kind: "hold",
      reason: "Held cash while inventory and scheduled costs are within plan.",
      insolvent: false,
    };
  }

  const ownedProperties = state.realEstate.properties.filter(
    (property) => property.ownerId === faction.organizationId,
  );
  const ownedPremises = candidateBusinesses(
    state,
    ownedProperties,
    treasury.balanceCents,
  );
  if (ownedPremises.length > 0) {
    const chosen = selectCandidate(ownedPremises, tieBreak);
    const established = establishRivalBusiness(
      state,
      faction.organizationId,
      chosen.propertyId,
      chosen.definitionId,
      minute,
    );
    if (established.ok) {
      state = fundAndStockBusiness(
        established.value,
        faction.organizationId,
        chosen.definitionId,
        minute,
      );
      return {
        state,
        kind: "establish_business",
        reason: "Opened an eligible business at a faction-owned property.",
        insolvent: false,
      };
    }
  }

  const candidates = candidateProperties(
    state,
    faction.organizationId,
    treasury.balanceCents,
  );
  if (candidates.length > 0) {
    const chosen = selectCandidate(candidates, tieBreak);
    const bought = executeFactionPropertyPurchase(
      state,
      {
        type: "buyProperty",
        requestId: rivalRequest(faction.organizationId, minute, "property"),
        propertyId: chosen.propertyId,
      },
      faction.organizationId,
    );
    if (bought.ok)
      return {
        state: bought.value,
        kind: "buy_property",
        reason:
          "Acquired an affordable commercial premise using faction funds.",
        insolvent: false,
      };
  }
  return {
    state,
    kind: "hold",
    reason: ownedProperties.length
      ? "No affordable business fit-out is available at current properties."
      : "Held reserves; no affordable eligible property was available.",
    insolvent: false,
  };
}

function candidateProperties(
  state: GameState,
  organizationId: string,
  treasuryCents: number,
): Candidate[] {
  const available = state.realEstate.properties
    .filter((property) => property.forSale)
    .flatMap((property) => {
      const propertyDefinition = PROPERTY_DEFINITIONS.find(
        (entry) => entry.id === property.propertyId,
      );
      if (!propertyDefinition) return [];
      const price = currentPropertyPriceCents(state, propertyDefinition);
      return candidateBusinesses(
        state,
        [{ ...property, ownerId: organizationId }],
        treasuryCents - price,
      ).map((business) => ({
        propertyId: property.propertyId,
        definitionId: business.definitionId,
        districtId: propertyDefinition.districtId,
        score: Math.floor(
          ((state.rivalEconomyState.districtDemandBps[
            propertyDefinition.districtId
          ] ?? 10_000) *
            1_000_000) /
            (price + business.fitOutCostCents),
        ),
      }));
    });
  return available.sort(compareCandidates);
}

type Candidate = {
  propertyId: string;
  definitionId: string;
  districtId: string;
  score: number;
};

function candidateBusinesses(
  state: GameState,
  properties: GameState["realEstate"]["properties"],
  availableCents: number,
): (Candidate & { fitOutCostCents: number })[] {
  const occupied = new Set(
    state.businessState.businesses
      .filter((business) => business.status === "active")
      .map((business) => business.propertyId),
  );
  const candidates: (Candidate & { fitOutCostCents: number })[] = [];
  for (const property of properties) {
    if (occupied.has(property.propertyId)) continue;
    const propertyDefinition = PROPERTY_DEFINITIONS.find(
      (entry) => entry.id === property.propertyId,
    );
    if (!propertyDefinition) continue;
    for (const business of BUSINESS_DEFINITIONS) {
      if (
        !business.requiredPropertyTypeIds.includes(
          propertyDefinition.propertyTypeId,
        ) ||
        availableCents <
          business.fitOutCostCents + RIVAL_MINIMUM_TREASURY_RESERVE_CENTS
      )
        continue;
      candidates.push({
        propertyId: property.propertyId,
        definitionId: business.id,
        districtId: propertyDefinition.districtId,
        fitOutCostCents: business.fitOutCostCents,
        score: Math.floor(
          ((state.rivalEconomyState.districtDemandBps[
            propertyDefinition.districtId
          ] ?? 10_000) *
            1_000_000) /
            business.fitOutCostCents,
        ),
      });
    }
  }
  return candidates.sort(compareCandidates);
}

function selectCandidate<T extends Candidate>(
  candidates: T[],
  tieBreak: number,
): T {
  const highest = candidates[0]!.score;
  const tied = candidates.filter((candidate) => candidate.score === highest);
  return tied[tieBreak % tied.length]!;
}

function compareCandidates(left: Candidate, right: Candidate): number {
  return (
    right.score - left.score ||
    compareIds(left.propertyId, right.propertyId) ||
    compareIds(left.definitionId, right.definitionId)
  );
}

function establishRivalBusiness(
  state: GameState,
  organizationId: string,
  propertyId: string,
  definitionId: string,
  minute: number,
): Result<GameState> {
  return executeFactionBusinessCommand(
    state,
    {
      type: "establishBusiness",
      requestId: rivalRequest(organizationId, minute, "business"),
      propertyId,
      definitionId,
    },
    organizationId,
  );
}

function fundAndStockBusiness(
  initialState: GameState,
  organizationId: string,
  definitionId: string,
  minute: number,
): GameState {
  let state = initialState;
  const business = state.businessState.businesses.find(
    (entry) =>
      entry.ownerId === organizationId &&
      entry.status === "active" &&
      entry.establishedMinute === minute,
  );
  if (!business) return state;
  const treasury = factionTreasury(state, organizationId);
  const reserve = RIVAL_MINIMUM_TREASURY_RESERVE_CENTS;
  if (!treasury || treasury.balanceCents <= reserve) return state;
  const amount = Math.min(
    RIVAL_BUSINESS_WORKING_CAPITAL_CENTS,
    treasury.balanceCents - reserve,
  );
  const funded = runBusinessCommand(state, organizationId, {
    type: "fundBusiness",
    requestId: rivalRequest(organizationId, minute, "initial-capital"),
    businessId: business.businessId,
    amountCents: amount,
  });
  if (!funded.ok) return state;
  state = funded.value;
  const definition = BUSINESS_DEFINITIONS.find(
    (entry) => entry.id === definitionId,
  );
  if (!definition) return state;
  const units = Math.min(
    RIVAL_BUSINESS_RESTOCK_UNITS,
    BUSINESS_STORAGE_CAPACITY_UNITS(business.definitionId),
    state.workforceState.supplierStock[definition.resourceId] ?? 0,
  );
  if (units <= 0) return state;
  const stocked = runBusinessCommand(state, organizationId, {
    type: "purchaseBusinessSupply",
    requestId: rivalRequest(organizationId, minute, "initial-stock"),
    businessId: business.businessId,
    units,
  });
  return stocked.ok
    ? updateSupplierPrice(stocked.value, definition.resourceId)
    : state;
}

function runBusinessCommand(
  state: GameState,
  organizationId: string,
  command: BusinessCommand,
): Result<GameState> {
  return executeFactionBusinessCommand(state, command, organizationId);
}

function updateSupplierPrice(state: GameState, resourceId: string): GameState {
  const stock = state.workforceState.supplierStock[resourceId] ?? 0;
  return {
    ...state,
    rivalEconomyState: {
      ...state.rivalEconomyState,
      supplierPriceBps: {
        ...state.rivalEconomyState.supplierPriceBps,
        [resourceId]: supplierPriceIndexBps(stock),
      },
    },
  };
}

function factionTreasury(state: GameState, organizationId: string) {
  const organization = state.organizationState.organizations.find(
    (entry) => entry.organizationId === organizationId,
  );
  return organization
    ? state.accounts[organization.treasuryAccountId]
    : undefined;
}

function businessCashId(businessId: string): string {
  return "account.business." + businessId + ".cash";
}

function BUSINESS_STORAGE_CAPACITY_UNITS(businessId: string): number {
  return businessId === "business.trading-stall"
    ? 100
    : businessId === "business.laundromat"
      ? 120
      : 80;
}

function rivalRequest(
  organizationId: string,
  minute: number,
  action: string,
): string {
  return "rival:" + organizationId + ":" + minute + ":" + action;
}

function taskId(number: number): string {
  return "task-" + number.toString().padStart(6, "0");
}

function compareIds(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function failure<T = never>(
  code: "OVERFLOW" | "INVALID_OPERATION" | "INVALID_TASK",
  message: string,
): Result<T> {
  return { ok: false, error: { code, message } };
}
