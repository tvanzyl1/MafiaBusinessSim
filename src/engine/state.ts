import { createRng } from "./rng";
import { initializePersonalState } from "./personal";
import { initializeRealEstateState } from "./realEstate";
import { initializeWorkforceState } from "./workforce";
import { initializeEventSystem } from "./events";
import {
  initializeFactionProperties,
  initializeOrganizationState,
} from "./organizations";
import {
  createInitialRivalEconomyState,
  initializeRivalEconomy,
} from "./rivals";
import { initializeTerritory } from "./territory";
import { initializeManagement } from "./management";
import { initializeCampaign } from "./campaign";
import type { GameDifficulty, GameState, Result } from "./types";

export function createInitialState(options: {
  seed: number;
  startingCashCents: number;
  playerName?: string;
  difficulty?: GameDifficulty;
}): Result<GameState> {
  const { seed, startingCashCents } = options;
  if (!Number.isSafeInteger(startingCashCents) || startingCashCents < 0) {
    return {
      ok: false,
      error: {
        code: "INVALID_AMOUNT",
        message: "Starting cash must be nonnegative safe integer cents.",
      },
    };
  }

  const rng = createRng(seed);
  if (!rng.ok) return rng;

  const playerId = "person-000001";
  const accounts = {
    "account.player.cash": {
      id: "account.player.cash",
      currency: "USD" as const,
      balanceCents: startingCashCents,
    },
    "account.external.world": {
      id: "account.external.world",
      currency: "USD" as const,
      balanceCents: -startingCashCents,
    },
    "account.player.arrears": {
      id: "account.player.arrears",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.rent": {
      id: "account.expense.rent",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.living": {
      id: "account.expense.living",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.asset.vehicles": {
      id: "account.asset.vehicles",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.player.loan_liability": {
      id: "account.player.loan_liability",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.player.loan_arrears": {
      id: "account.player.loan_arrears",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.loan_interest": {
      id: "account.expense.loan_interest",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.asset.properties": {
      id: "account.asset.properties",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.asset.development_escrow": {
      id: "account.asset.development_escrow",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.external.minor_faction_capital": {
      id: "account.external.minor_faction_capital",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.minor_faction_upkeep": {
      id: "account.expense.minor_faction_upkeep",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.asset.lease_deposits": {
      id: "account.asset.lease_deposits",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.asset.property_tenant_deposit_escrow": {
      id: "account.asset.property_tenant_deposit_escrow",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.player.property_arrears": {
      id: "account.player.property_arrears",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.property_rent": {
      id: "account.expense.property_rent",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.property_sale_loss": {
      id: "account.expense.property_sale_loss",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.income.property_sale_gain": {
      id: "account.income.property_sale_gain",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.asset.property_rent_receivable": {
      id: "account.asset.property_rent_receivable",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.liability.property_tenant_deposits": {
      id: "account.liability.property_tenant_deposits",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.property_rent_receivable_writeoff": {
      id: "account.expense.property_rent_receivable_writeoff",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.property_maintenance": {
      id: "account.expense.property_maintenance",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.property_legal": {
      id: "account.expense.property_legal",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.asset.business_equipment": {
      id: "account.asset.business_equipment",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.asset.business_inventory": {
      id: "account.asset.business_inventory",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.business_revenue": {
      id: "account.expense.business_revenue",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.business_cogs": {
      id: "account.expense.business_cogs",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.business_operating": {
      id: "account.expense.business_operating",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.business_maintenance": {
      id: "account.expense.business_maintenance",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.business_closure": {
      id: "account.expense.business_closure",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.player.business_arrears": {
      id: "account.player.business_arrears",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.player.payroll_arrears": {
      id: "account.player.payroll_arrears",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.payroll": {
      id: "account.expense.payroll",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.external_delivery": {
      id: "account.expense.external_delivery",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.supply_loss": {
      id: "account.expense.supply_loss",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.vehicle_maintenance": {
      id: "account.expense.vehicle_maintenance",
      currency: "USD" as const,
      balanceCents: 0,
    },
    "account.expense.event_resolution": {
      id: "account.expense.event_resolution",
      currency: "USD" as const,
      balanceCents: 0,
    },
  };

  const personal = initializePersonalState({
    playerName: options.playerName ?? "Player",
    difficulty: options.difficulty ?? "standard",
    clockMinute: 0,
    rng: rng.value,
    nextId: 2,
  });
  const realEstate = initializeRealEstateState({
    clockMinute: 0,
    nextId: personal.nextId,
  });
  const eventRuntime = initializeEventSystem(0, realEstate.nextId);
  const organizationRuntime = initializeOrganizationState();

  const initial: GameState = {
    stateVersion: 14,
    revision: 0,
    clockMinute: 0,
    playerId,
    rng: personal.rng,
    nextId: eventRuntime.nextId,
    accounts: { ...accounts, ...organizationRuntime.accounts },
    journal: [
      {
        id: "journal-000001",
        minute: 0,
        cause: "opening_balance",
        requestId: "system.opening_balance",
        postings: [
          { accountId: "account.player.cash", deltaCents: startingCashCents },
          {
            accountId: "account.external.world",
            deltaCents: -startingCashCents,
          },
        ],
      },
    ],
    journalArchive: {
      archivedTransactionCount: 0,
      throughMinute: 0,
      openingBalances: {},
      months: [],
      pinnedTransactions: [],
    },
    appliedRequestIds: ["system.opening_balance"],
    scheduledTasks: [
      ...personal.scheduledTasks,
      ...realEstate.scheduledTasks,
      ...eventRuntime.scheduledTasks,
    ],
    personal: personal.personal,
    realEstate: realEstate.realEstate,
    businessState: {
      businesses: [],
      nextBusinessNumber: 1,
      totalArrearsCents: 0,
    },
    workforceState: initializeWorkforceState(),
    eventSystem: eventRuntime.eventSystem,
    organizationState: organizationRuntime.organizationState,
    rivalEconomyState: createInitialRivalEconomyState(),
    territoryState: {
      nextUpdateMinute: 1_440,
      nextMinorEmergenceMinute: 43_200,
      minorFactions: [],
      factionRelationships: [],
      districtInfluence: {},
      districtPopulationUnits: {},
      developmentProjects: [],
    },
    managementState: {
      policies: [],
      exceptions: [],
      budgetUsage: [],
      nextReviewMinute: 360,
    },
    campaignState: {
      completions: [],
      achievements: [],
      contactArcSteps: [],
      lifetimeIncomeCents: 0,
      journalCursor: 0,
      influenceSinceMinute: {},
      nextReviewMinute: 1_440,
    },
    loanState: { loans: [], nextLoanNumber: 1 },
  };
  const withFactionProperties = initializeFactionProperties(initial);
  if (!withFactionProperties.ok) return withFactionProperties;
  const withRivals = initializeRivalEconomy(withFactionProperties.value);
  if (!withRivals.ok) return withRivals;
  const territory = initializeTerritory(withRivals.value);
  if (!territory.ok) return territory;
  const management = initializeManagement(territory.value);
  if (!management.ok) return management;
  const campaign = initializeCampaign(management.value);
  return campaign.ok
    ? { ok: true, value: { ...campaign.value, stateVersion: 14 } }
    : campaign;
}
