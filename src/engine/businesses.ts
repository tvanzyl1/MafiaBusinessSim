import {
  BUSINESS_DEFINITIONS,
  BUSINESS_DEMAND_BPS_BY_DISTRICT,
  BUSINESS_EQUIPMENT_RESIDUAL_BPS,
  BUSINESS_MAX_UPGRADE_LEVEL,
  validateBusinessContent,
} from "../content/business";
import { DISTRICT_DEFINITIONS } from "../content/city";
import { recordLedgerTransaction } from "./ledger";
import {
  appendAppliedRequestIds,
  hasAppliedRequestId,
} from "./workingCollections";
import {
  BUSINESS_STORAGE_CAPACITY_UNITS,
  WORKER_CUSTOMERS_PER_HOUR,
} from "../content/workforce";
import {
  currentSupplyUnitPriceCents,
  supplierPriceIndexBps,
} from "./marketPricing";
import { propertyDefinitionForState } from "./propertyCatalog";
import { defaultBusinessName, normalizeBusinessName } from "./businessNames";
import type {
  BusinessCommand,
  BusinessHourTask,
  BusinessInstance,
  BusinessState,
  DomainError,
  GameState,
  Result,
} from "./types";

const MINUTES_PER_HOUR = 60;
export function initializeBusinessState(): BusinessState {
  return { businesses: [], nextBusinessNumber: 1, totalArrearsCents: 0 };
}

export function executeBusinessCommand(
  state: GameState,
  command: BusinessCommand,
): Result<GameState> {
  return executeBusinessCommandAsOwner(state, command, state.playerId);
}

export function executeFactionBusinessCommand(
  state: GameState,
  command: BusinessCommand,
  organizationId: string,
): Result<GameState> {
  const faction = state.organizationState.organizations.some(
    (entry) =>
      entry.organizationId === organizationId &&
      entry.kind === "faction" &&
      entry.status === "active",
  );
  if (!faction)
    return failure("INVALID_OPERATION", "Faction authority is unavailable.");
  return executeBusinessCommandAsOwner(state, command, organizationId);
}

function executeBusinessCommandAsOwner(
  state: GameState,
  command: BusinessCommand,
  ownerId: string,
): Result<GameState> {
  if (!validRequestId(command.requestId))
    return failure(
      "INVALID_REQUEST_ID",
      "Request ID must contain 1–120 characters.",
    );
  if (hasAppliedRequestId(state.appliedRequestIds, command.requestId))
    return failure("DUPLICATE_REQUEST", "Request ID has already been applied.");
  if (validateBusinessContent().length > 0)
    return failure("INVALID_BUSINESS", "Business content is invalid.");
  if (command.type !== "establishBusiness") {
    const business = state.businessState.businesses.find(
      (entry) => entry.businessId === command.businessId,
    );
    if (!business || business.ownerId !== ownerId)
      return failure(
        "INVALID_OPERATION",
        "Only the business owner can issue this command.",
      );
  }
  switch (command.type) {
    case "establishBusiness":
      return establishBusiness(state, command, ownerId);
    case "renameBusiness":
      return renameBusiness(state, command, ownerId);
    case "purchaseBusinessSupply":
      return purchaseSupply(state, command);
    case "fundBusiness":
      return fundBusiness(state, command, ownerId);
    case "withdrawBusinessFunds":
      return withdrawBusinessFunds(state, command, ownerId);
    case "setBusinessPrice":
      return setBusinessPrice(state, command);
    case "setBusinessOpen":
      return setBusinessOpen(state, command);
    case "setBusinessStaffing":
      return setBusinessStaffing(state, command);
    case "upgradeBusiness":
      return upgradeBusiness(state, command);
    case "closeBusiness":
      return closeBusiness(state, command, state.clockMinute, ownerId);
    case "payBusinessArrears":
      return payBusinessArrears(state, command);
    case "sellBusiness":
      return sellBusiness(state, command);
  }
}

export function settleBusinessHourBatch(
  state: GameState,
  tasks: BusinessHourTask[],
): Result<GameState> {
  if (tasks.length === 0) return { ok: true, value: state };
  const taskByBusiness = new Map(tasks.map((task) => [task.businessId, task]));
  const dueBusinesses: BusinessInstance[] = [];
  for (const task of tasks) {
    const business = state.businessState.businesses.find(
      (entry) => entry.businessId === task.businessId,
    );
    if (
      !business ||
      business.status !== "active" ||
      business.nextTradeMinute !== task.dueMinute ||
      task.dueMinute !== tasks[0]!.dueMinute ||
      taskByBusiness.size !== tasks.length
    )
      return failure(
        "INVALID_TASK",
        `Business hour task ${task.id} is invalid.`,
      );
    dueBusinesses.push(business);
  }

  let draft = state;
  const updated = new Map<string, BusinessInstance>();
  for (const original of dueBusinesses.sort((a, b) =>
    compareIds(a.businessId, b.businessId),
  )) {
    let business = original;
    const definition = BUSINESS_DEFINITIONS.find(
      (entry) => entry.id === business.definitionId,
    )!;
    const cashId = businessCashAccountId(business.businessId);
    const cash = draft.accounts[cashId];
    if (!cash)
      return failure(
        "INVALID_ACCOUNT",
        `Business cash account ${cashId} is missing.`,
      );

    const paidCents = Math.min(
      cash.balanceCents,
      definition.hourlyOperatingCostCents,
    );
    const unpaidCents = definition.hourlyOperatingCostCents - paidCents;
    const cost = recordLedgerTransaction(draft, {
      requestId: `business:operating:${business.businessId}:${business.nextTradeMinute}`,
      minute: business.nextTradeMinute,
      cause: "business_operating_cost",
      postings: [
        { accountId: cashId, deltaCents: -paidCents },
        {
          accountId: "account.expense.business_operating",
          deltaCents: definition.hourlyOperatingCostCents,
        },
        ...(unpaidCents > 0
          ? [
              {
                accountId: businessArrearsAccountId(
                  business.ownerId,
                  state.playerId,
                ),
                deltaCents: -unpaidCents,
              },
            ]
          : []),
      ],
    });
    if (!cost.ok) return cost;
    draft = cost.value;
    if (unpaidCents > 0) {
      business = {
        ...business,
        arrearsCents: business.arrearsCents + unpaidCents,
      };
    }
    business = {
      ...business,
      operatingCostCents:
        business.operatingCostCents + definition.hourlyOperatingCostCents,
    };
    updated.set(business.businessId, business);
  }

  const eligible = dueBusinesses
    .map((business) => updated.get(business.businessId)!)
    .filter(
      (business) =>
        !state.eventSystem.suspendedTargetIds.includes(business.businessId) &&
        canTrade(business, definitionFor(business), business.nextTradeMinute),
    );
  const groups = new Map<string, BusinessInstance[]>();
  for (const business of eligible) {
    const property = propertyDefinitionForState(state, business.propertyId)!;
    const definition = definitionFor(business);
    const key = `${property.districtId}:${definition.category}`;
    const group = groups.get(key) ?? [];
    group.push(business);
    groups.set(key, group);
  }

  for (const group of groups.values()) {
    group.sort((a, b) => compareIds(a.businessId, b.businessId));
    const districtId = propertyDefinitionForState(
      state,
      group[0]!.propertyId,
    )!.districtId;
    const districtFactor =
      state.rivalEconomyState.districtDemandBps[districtId] ??
      BUSINESS_DEMAND_BPS_BY_DISTRICT[districtId] ??
      10_000;
    const baseDemand = Math.max(
      ...group.map((business) => definitionFor(business).demandPerDistrictHour),
    );
    const totalDemand = Math.floor((baseDemand * districtFactor) / 10_000);
    const caps = group.map((business) => {
      const definition = definitionFor(business);
      const nominal =
        definition.customersPerHour +
        business.upgradeLevel * definition.upgradeCapacityPerLevel;
      const stockCap = Math.floor(
        business.stockUnits / definition.unitsPerCustomer,
      );
      const workers = state.workforceState.employees.filter(
        (employee) =>
          employee.status === "active" &&
          employee.role === "worker" &&
          employee.assignedBusinessId === business.businessId,
      ).length;
      const conditionCapacity = Math.floor(
        (nominal * business.equipmentCondition) / 100,
      );
      return Math.min(
        conditionCapacity * business.staffingUnits +
          workers *
            Math.floor(
              (WORKER_CUSTOMERS_PER_HOUR * business.equipmentCondition) / 100,
            ),
        stockCap,
      );
    });
    const weights = group.map((business) => {
      const definition = definitionFor(business);
      return Math.max(
        2_500,
        Math.min(
          15_000,
          Math.floor(
            (definition.pricePerCustomerCents * 10_000) /
              business.pricePerCustomerCents,
          ),
        ),
      );
    });
    const allocations = allocateWeightedDemand(totalDemand, caps, weights);
    for (const [index, business] of group.entries()) {
      const customers = allocations[index] ?? 0;
      if (customers <= 0) continue;
      const definition = definitionFor(business);
      const unitsUsed = customers * definition.unitsPerCustomer;
      const cogsCents = costForUnits(
        business.stockCostCents,
        business.stockUnits,
        unitsUsed,
      );
      const revenueCents = customers * business.pricePerCustomerCents;
      if (
        !Number.isSafeInteger(cogsCents) ||
        !Number.isSafeInteger(revenueCents)
      )
        return failure(
          "OVERFLOW",
          `Business ${business.businessId} trade exceeds safe cents.`,
        );
      const transaction = recordLedgerTransaction(draft, {
        requestId: `business:trade:${business.businessId}:${business.nextTradeMinute}`,
        minute: business.nextTradeMinute,
        cause: "business_trade",
        postings: [
          {
            accountId: businessCashAccountId(business.businessId),
            deltaCents: revenueCents,
          },
          {
            accountId: "account.expense.business_revenue",
            deltaCents: -revenueCents,
          },
          {
            accountId: businessInventoryAccountId(
              business.ownerId,
              state.playerId,
            ),
            deltaCents: -cogsCents,
          },
          { accountId: "account.expense.business_cogs", deltaCents: cogsCents },
        ],
      });
      if (!transaction.ok) return transaction;
      draft = transaction.value;
      const stockUnits = business.stockUnits - unitsUsed;
      updated.set(business.businessId, {
        ...business,
        stockUnits,
        stockCostCents: business.stockCostCents - cogsCents,
        customersServed: business.customersServed + customers,
        revenueCents: business.revenueCents + revenueCents,
        costOfGoodsCents: business.costOfGoodsCents + cogsCents,
      });
    }
  }

  const businesses = state.businessState.businesses.map((business) => {
    const task = taskByBusiness.get(business.businessId);
    if (!task) return business;
    const after = updated.get(business.businessId) ?? business;
    return { ...after, nextTradeMinute: task.dueMinute + MINUTES_PER_HOUR };
  });
  const scheduledTasks = draft.scheduledTasks.filter(
    (task) => !tasks.some((entry) => entry.id === task.id),
  );
  let nextId = draft.nextId;
  for (const task of tasks) {
    const next: BusinessHourTask = {
      id: taskId(nextId++),
      dueMinute: task.dueMinute + MINUTES_PER_HOUR,
      phase: task.phase,
      kind: "business_hour",
      businessId: task.businessId,
    };
    scheduledTasks.push(next);
  }
  return {
    ok: true,
    value: {
      ...draft,
      revision: state.revision + 1,
      nextId,
      businessState: {
        ...draft.businessState,
        businesses,
        totalArrearsCents: businesses.reduce(
          (sum, business) => sum + business.arrearsCents,
          0,
        ),
      },
      scheduledTasks,
    },
  };
}

function establishBusiness(
  state: GameState,
  command: Extract<BusinessCommand, { type: "establishBusiness" }>,
  ownerId: string,
): Result<GameState> {
  const definition = BUSINESS_DEFINITIONS.find(
    (entry) => entry.id === command.definitionId,
  );
  const propertyDefinition = propertyDefinitionForState(
    state,
    command.propertyId,
  );
  const property = state.realEstate.properties.find(
    (entry) => entry.propertyId === command.propertyId,
  );
  if (!definition || !propertyDefinition || !property)
    return failure(
      "INVALID_BUSINESS",
      "Business or property definition was not found.",
    );
  const name =
    command.name === undefined
      ? defaultBusinessName(command.definitionId, command.propertyId)
      : normalizeBusinessName(command.name);
  if (!name)
    return failure(
      "INVALID_BUSINESS",
      "Business name must contain 1–40 non-whitespace characters.",
    );
  const lease = state.realEstate.leases.find(
    (entry) =>
      entry.propertyId === command.propertyId && entry.status === "active",
  );
  if (lease && lease.tenantId === state.playerId && ownerId !== state.playerId)
    return failure(
      "INVALID_BUSINESS",
      "This property is occupied by an active tenant.",
    );
  const organization =
    ownerId === state.playerId
      ? undefined
      : state.organizationState.organizations.find(
          (entry) =>
            entry.organizationId === ownerId &&
            entry.kind === "faction" &&
            entry.status === "active",
        );
  const hasOccupancy =
    property.ownerId === ownerId || lease?.tenantId === ownerId;
  const hasFit = definition.requiredPropertyTypeIds.includes(
    propertyDefinition.propertyTypeId,
  );
  if (
    !hasOccupancy ||
    !hasFit ||
    (ownerId === state.playerId &&
      !DISTRICT_DEFINITIONS.find(
        (entry) => entry.id === propertyDefinition.districtId,
      )?.initiallyAccessible) ||
    (ownerId !== state.playerId && !organization)
  )
    return failure(
      "INVALID_BUSINESS",
      "Business requires an eligible property you own or lease in an accessible district.",
    );
  if (
    state.businessState.businesses.some(
      (entry) =>
        entry.propertyId === command.propertyId && entry.status === "active",
    )
  )
    return failure(
      "INVALID_BUSINESS",
      "This property already has an active business.",
    );
  const ownerCashAccountId =
    organization?.treasuryAccountId ?? "account.player.cash";
  const cash = state.accounts[ownerCashAccountId];
  if (!cash)
    return failure("INVALID_ACCOUNT", "Player cash account is missing.");
  if (cash.balanceCents < definition.fitOutCostCents)
    return failure(
      "INSUFFICIENT_FUNDS",
      "There is not enough cash for the business fit-out.",
    );
  const businessId = `business-${state.businessState.nextBusinessNumber.toString().padStart(6, "0")}`;
  const nextTradeMinute = nextHour(state.clockMinute);
  if (!Number.isSafeInteger(nextTradeMinute))
    return failure("OVERFLOW", "Business schedule exceeds safe game minutes.");
  const cashId = businessCashAccountId(businessId);
  const withAccount: GameState = {
    ...state,
    accounts: {
      ...state.accounts,
      [cashId]: { id: cashId, currency: "USD", balanceCents: 0 },
    },
  };
  const posted = recordLedgerTransaction(withAccount, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "business_establishment",
    postings: [
      {
        accountId: ownerCashAccountId,
        deltaCents: -definition.fitOutCostCents,
      },
      {
        accountId: businessEquipmentAccountId(ownerId, state.playerId),
        deltaCents: definition.fitOutCostCents,
      },
    ],
  });
  if (!posted.ok) return posted;
  const business: BusinessInstance = {
    businessId,
    name,
    definitionId: definition.id,
    propertyId: command.propertyId,
    ownerId,
    status: "active",
    establishedMinute: state.clockMinute,
    isOpen: true,
    pricePerCustomerCents: definition.pricePerCustomerCents,
    stockUnits: 0,
    stockCostCents: 0,
    staffingUnits: 1,
    upgradeLevel: 0,
    equipmentCondition: 100,
    arrearsCents: 0,
    nextTradeMinute,
    customersServed: 0,
    revenueCents: 0,
    costOfGoodsCents: 0,
    operatingCostCents: 0,
    assignedEmployeeIds: [],
    inboundUnits: 0,
    inboundCostCents: 0,
  };
  const task: BusinessHourTask = {
    id: taskId(posted.value.nextId),
    dueMinute: nextTradeMinute,
    phase: 1,
    kind: "business_hour",
    businessId,
  };
  return {
    ok: true,
    value: {
      ...posted.value,
      nextId: posted.value.nextId + 1,
      businessState: {
        ...posted.value.businessState,
        businesses: [...posted.value.businessState.businesses, business],
        nextBusinessNumber: state.businessState.nextBusinessNumber + 1,
      },
      scheduledTasks: [...posted.value.scheduledTasks, task],
    },
  };
}

function renameBusiness(
  state: GameState,
  command: Extract<BusinessCommand, { type: "renameBusiness" }>,
  ownerId: string,
): Result<GameState> {
  const business = state.businessState.businesses.find(
    (entry) => entry.businessId === command.businessId,
  );
  const name = normalizeBusinessName(command.name);
  if (!name)
    return failure(
      "INVALID_BUSINESS",
      "Business name must contain 1–40 non-whitespace characters.",
    );
  if (
    !business ||
    business.ownerId !== state.playerId ||
    ownerId !== state.playerId ||
    business.status !== "active"
  )
    return failure(
      "INVALID_BUSINESS",
      "Only an active player-owned business can be renamed.",
    );
  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
        command.requestId,
      ]),
      businessState: {
        ...state.businessState,
        businesses: state.businessState.businesses.map((entry) =>
          entry.businessId === business.businessId ? { ...entry, name } : entry,
        ),
      },
    },
  };
}

function purchaseSupply(
  state: GameState,
  command: Extract<BusinessCommand, { type: "purchaseBusinessSupply" }>,
): Result<GameState> {
  const business = activeBusiness(state, command.businessId);
  if (!business)
    return failure("INVALID_BUSINESS", "Active business was not found.");
  if (
    !Number.isSafeInteger(command.units) ||
    command.units <= 0 ||
    command.units > 10_000
  )
    return failure(
      "INVALID_INVENTORY",
      "Supply quantity must be from 1 to 10,000 units.",
    );
  const definition = definitionFor(business);
  const capacity = BUSINESS_STORAGE_CAPACITY_UNITS[business.definitionId] ?? 0;
  const availableSupplierUnits =
    state.workforceState.supplierStock[definition.resourceId] ?? 0;
  if (
    business.stockUnits + business.inboundUnits + command.units > capacity ||
    availableSupplierUnits < command.units
  )
    return failure(
      "INVALID_INVENTORY",
      "Supply exceeds available stock or business storage capacity.",
    );
  const unitCostCents = currentSupplyUnitPriceCents(state, definition);
  const costCents = command.units * unitCostCents;
  if (
    !Number.isSafeInteger(costCents) ||
    !Number.isSafeInteger(business.stockUnits + command.units) ||
    !Number.isSafeInteger(business.stockCostCents + costCents)
  )
    return failure("OVERFLOW", "Supply order exceeds safe inventory or cents.");
  const cashId = businessCashAccountId(business.businessId);
  const cash = state.accounts[cashId];
  if (!cash || cash.balanceCents < costCents)
    return failure(
      "INSUFFICIENT_FUNDS",
      "Business cash is too low for this supply order.",
    );
  const transaction = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "business_supply_purchase",
    postings: [
      { accountId: cashId, deltaCents: -costCents },
      {
        accountId: businessInventoryAccountId(business.ownerId, state.playerId),
        deltaCents: costCents,
      },
    ],
  });
  if (!transaction.ok) return transaction;
  const updated = updateBusiness(transaction.value, business.businessId, {
    stockUnits: business.stockUnits + command.units,
    stockCostCents: business.stockCostCents + costCents,
  });
  if (!updated.ok) return updated;
  const supplierStock = {
    ...updated.value.workforceState.supplierStock,
    [definition.resourceId]: availableSupplierUnits - command.units,
  };
  return {
    ok: true,
    value: {
      ...updated.value,
      workforceState: {
        ...updated.value.workforceState,
        supplierStock,
      },
      rivalEconomyState: {
        ...updated.value.rivalEconomyState,
        supplierPriceBps: {
          ...updated.value.rivalEconomyState.supplierPriceBps,
          [definition.resourceId]: supplierPriceIndexBps(
            supplierStock[definition.resourceId] ?? 0,
          ),
        },
      },
    },
  };
}

function fundBusiness(
  state: GameState,
  command: Extract<BusinessCommand, { type: "fundBusiness" }>,
  ownerId: string,
): Result<GameState> {
  const business = activeBusiness(state, command.businessId);
  if (!business)
    return failure("INVALID_BUSINESS", "Active business was not found.");
  if (!Number.isSafeInteger(command.amountCents) || command.amountCents <= 0)
    return failure(
      "INVALID_AMOUNT",
      "Funding must be positive safe integer cents.",
    );
  const sourceAccountId =
    ownerId === state.playerId
      ? "account.player.cash"
      : state.organizationState.organizations.find(
          (entry) => entry.organizationId === ownerId,
        )?.treasuryAccountId;
  const personalCash = sourceAccountId
    ? state.accounts[sourceAccountId]
    : undefined;
  const businessCashId = businessCashAccountId(business.businessId);
  const businessCash = state.accounts[businessCashId];
  if (!personalCash || !businessCash)
    return failure("INVALID_ACCOUNT", "Cash account is missing.");
  if (personalCash.balanceCents < command.amountCents)
    return failure(
      "INSUFFICIENT_FUNDS",
      "Owner treasury is too low for this transfer.",
    );
  if (!Number.isSafeInteger(businessCash.balanceCents + command.amountCents))
    return failure(
      "OVERFLOW",
      "Business cash would exceed safe integer cents.",
    );
  return recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "business_funding",
    postings: [
      { accountId: sourceAccountId!, deltaCents: -command.amountCents },
      { accountId: businessCashId, deltaCents: command.amountCents },
    ],
  });
}

function withdrawBusinessFunds(
  state: GameState,
  command: Extract<BusinessCommand, { type: "withdrawBusinessFunds" }>,
  ownerId: string,
): Result<GameState> {
  const business = activeBusiness(state, command.businessId);
  if (!business)
    return failure("INVALID_BUSINESS", "Active business was not found.");
  if (ownerId !== state.playerId || business.ownerId !== state.playerId)
    return failure(
      "INVALID_OPERATION",
      "Only the player can withdraw cash from a player-owned business.",
    );
  if (!Number.isSafeInteger(command.amountCents) || command.amountCents <= 0)
    return failure(
      "INVALID_AMOUNT",
      "Withdrawal must be positive safe integer cents.",
    );
  const businessCashId = businessCashAccountId(business.businessId);
  const businessCash = state.accounts[businessCashId];
  const personalCash = state.accounts["account.player.cash"];
  if (!businessCash || !personalCash)
    return failure("INVALID_ACCOUNT", "Cash account is missing.");
  if (businessCash.balanceCents < command.amountCents)
    return failure(
      "INSUFFICIENT_FUNDS",
      "Business cash is too low for this withdrawal.",
    );
  if (!Number.isSafeInteger(personalCash.balanceCents + command.amountCents))
    return failure(
      "OVERFLOW",
      "Personal cash would exceed safe integer cents.",
    );
  return recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "business_owner_withdrawal",
    postings: [
      { accountId: businessCashId, deltaCents: -command.amountCents },
      {
        accountId: "account.player.cash",
        deltaCents: command.amountCents,
      },
    ],
  });
}

function setBusinessPrice(
  state: GameState,
  command: Extract<BusinessCommand, { type: "setBusinessPrice" }>,
): Result<GameState> {
  const business = activeBusiness(state, command.businessId);
  if (!business)
    return failure("INVALID_BUSINESS", "Active business was not found.");
  if (
    !Number.isSafeInteger(command.pricePerCustomerCents) ||
    command.pricePerCustomerCents < 1 ||
    command.pricePerCustomerCents > 100_000
  )
    return failure(
      "INVALID_AMOUNT",
      "Price must be from 1 cent to $1,000 per customer.",
    );
  if (command.pricePerCustomerCents === business.pricePerCustomerCents)
    return failure(
      "INVALID_BUSINESS",
      "New price must differ from the current price.",
    );
  return commitBusinessUpdate(state, command, business, {
    pricePerCustomerCents: command.pricePerCustomerCents,
  });
}

function setBusinessOpen(
  state: GameState,
  command: Extract<BusinessCommand, { type: "setBusinessOpen" }>,
): Result<GameState> {
  const business = activeBusiness(state, command.businessId);
  if (!business || typeof command.isOpen !== "boolean")
    return failure(
      "INVALID_BUSINESS",
      "Business or open-state value is invalid.",
    );
  return commitBusinessUpdate(state, command, business, {
    isOpen: command.isOpen,
  });
}

function setBusinessStaffing(
  state: GameState,
  command: Extract<BusinessCommand, { type: "setBusinessStaffing" }>,
): Result<GameState> {
  const business = activeBusiness(state, command.businessId);
  if (!business || (command.staffingUnits !== 0 && command.staffingUnits !== 1))
    return failure(
      "INVALID_BUSINESS",
      "Staffing must be either unstaffed or owner-operated.",
    );
  return commitBusinessUpdate(state, command, business, {
    staffingUnits: command.staffingUnits,
  });
}

function upgradeBusiness(
  state: GameState,
  command: Extract<BusinessCommand, { type: "upgradeBusiness" }>,
): Result<GameState> {
  const business = activeBusiness(state, command.businessId);
  if (!business)
    return failure("INVALID_BUSINESS", "Active business was not found.");
  if (business.upgradeLevel >= BUSINESS_MAX_UPGRADE_LEVEL)
    return failure(
      "INVALID_BUSINESS",
      "This business has reached its fit-out upgrade limit.",
    );
  const definition = definitionFor(business);
  const cashId = businessCashAccountId(business.businessId);
  const cash = state.accounts[cashId];
  if (!cash || cash.balanceCents < definition.upgradeCostCents)
    return failure(
      "INSUFFICIENT_FUNDS",
      "Business cash is too low for this fit-out upgrade.",
    );
  const posted = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "business_upgrade",
    postings: [
      { accountId: cashId, deltaCents: -definition.upgradeCostCents },
      {
        accountId: businessEquipmentAccountId(business.ownerId, state.playerId),
        deltaCents: definition.upgradeCostCents,
      },
    ],
  });
  if (!posted.ok) return posted;
  return updateBusiness(posted.value, business.businessId, {
    upgradeLevel: business.upgradeLevel + 1,
  });
}

export function closeBusinessesForLeaseEnd(
  state: GameState,
  propertyId: string,
  minute: number,
): Result<GameState> {
  let draft = state;
  const expired = state.businessState.businesses.filter(
    (entry) => entry.propertyId === propertyId && entry.status === "active",
  );
  for (const business of expired) {
    const result = closeBusiness(
      draft,
      {
        type: "closeBusiness",
        requestId: `business:lease-expired:${business.businessId}:${minute}`,
        businessId: business.businessId,
      },
      minute,
      business.ownerId,
    );
    if (!result.ok) return result;
    draft = result.value;
  }
  return { ok: true, value: draft };
}

function closeBusiness(
  state: GameState,
  command: Extract<BusinessCommand, { type: "closeBusiness" }>,
  minute = state.clockMinute,
  ownerId = state.playerId,
): Result<GameState> {
  const business = activeBusiness(state, command.businessId);
  if (!business)
    return failure("INVALID_BUSINESS", "Active business was not found.");
  if (business.inboundUnits > 0)
    return failure(
      "INVALID_OPERATION",
      "Cancel or complete inbound supply runs before closing this business.",
    );
  const cashId = businessCashAccountId(business.businessId);
  const cash = state.accounts[cashId];
  if (!cash)
    return failure("INVALID_ACCOUNT", "Business cash account is missing.");
  const inventoryCost = business.stockCostCents;
  const equipmentBookValue =
    definitionFor(business).fitOutCostCents +
    business.upgradeLevel * definitionFor(business).upgradeCostCents;
  const postings = [
    ...(cash.balanceCents > 0
      ? [
          { accountId: cashId, deltaCents: -cash.balanceCents },
          {
            accountId:
              ownerId === state.playerId
                ? "account.player.cash"
                : state.organizationState.organizations.find(
                    (entry) => entry.organizationId === ownerId,
                  )!.treasuryAccountId,
            deltaCents: cash.balanceCents,
          },
        ]
      : []),
    ...(inventoryCost > 0
      ? [
          {
            accountId: businessInventoryAccountId(
              business.ownerId,
              state.playerId,
            ),
            deltaCents: -inventoryCost,
          },
          {
            accountId: "account.expense.business_closure",
            deltaCents: inventoryCost,
          },
        ]
      : []),
    ...(equipmentBookValue > 0
      ? [
          {
            accountId: businessEquipmentAccountId(
              business.ownerId,
              state.playerId,
            ),
            deltaCents: -equipmentBookValue,
          },
          {
            accountId: "account.expense.business_closure",
            deltaCents: equipmentBookValue,
          },
        ]
      : []),
  ];
  const posted = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute,
    cause: "business_closure",
    postings,
  });
  if (!posted.ok) return posted;
  const draft = posted.value;
  const businesses = draft.businessState.businesses.map((entry) =>
    entry.businessId === business.businessId
      ? {
          ...entry,
          status: "closed" as const,
          isOpen: false,
          stockUnits: 0,
          stockCostCents: 0,
          assignedEmployeeIds: [],
        }
      : entry,
  );
  return {
    ok: true,
    value: {
      ...draft,
      businessState: { ...draft.businessState, businesses },
      scheduledTasks: draft.scheduledTasks.filter(
        (task) =>
          !(
            (task.kind === "business_hour" &&
              task.businessId === business.businessId) ||
            (task.kind === "employee_payroll" &&
              state.workforceState.employees.some(
                (employee) =>
                  employee.employeeId === task.employeeId &&
                  employee.assignedBusinessId === business.businessId,
              ))
          ),
      ),
      workforceState: {
        ...draft.workforceState,
        employees: draft.workforceState.employees.map((employee) =>
          employee.assignedBusinessId === business.businessId
            ? { ...employee, assignedBusinessId: null, nextPayrollMinute: null }
            : employee,
        ),
      },
      managementState: {
        ...draft.managementState,
        policies: draft.managementState.policies.filter(
          (policy) => policy.businessId !== business.businessId,
        ),
        exceptions: draft.managementState.exceptions.map((exception) =>
          exception.businessId === business.businessId
            ? { ...exception, status: "resolved" as const }
            : exception,
        ),
      },
    },
  };
}

function payBusinessArrears(
  state: GameState,
  command: Extract<BusinessCommand, { type: "payBusinessArrears" }>,
): Result<GameState> {
  const business = state.businessState.businesses.find(
    (entry) => entry.businessId === command.businessId,
  );
  if (!business) return failure("INVALID_BUSINESS", "Business was not found.");
  if (
    !Number.isSafeInteger(command.amountCents) ||
    command.amountCents <= 0 ||
    command.amountCents > business.arrearsCents
  )
    return failure(
      "INVALID_AMOUNT",
      "Payment must be within this business's arrears.",
    );
  const personalCash = state.accounts["account.player.cash"];
  if (!personalCash || personalCash.balanceCents < command.amountCents)
    return failure(
      "INSUFFICIENT_FUNDS",
      "Personal cash is too low to settle these business arrears.",
    );
  const posted = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "business_arrears_payment",
    postings: [
      { accountId: "account.player.cash", deltaCents: -command.amountCents },
      {
        accountId: "account.player.business_arrears",
        deltaCents: command.amountCents,
      },
    ],
  });
  if (!posted.ok) return posted;
  const businesses = posted.value.businessState.businesses.map((entry) =>
    entry.businessId === business.businessId
      ? { ...entry, arrearsCents: entry.arrearsCents - command.amountCents }
      : entry,
  );
  return {
    ok: true,
    value: {
      ...posted.value,
      businessState: {
        ...posted.value.businessState,
        businesses,
        totalArrearsCents:
          posted.value.businessState.totalArrearsCents - command.amountCents,
      },
    },
  };
}

function sellBusiness(
  state: GameState,
  command: Extract<BusinessCommand, { type: "sellBusiness" }>,
): Result<GameState> {
  const business = activeBusiness(state, command.businessId);
  if (!business)
    return failure("INVALID_BUSINESS", "Active business was not found.");
  if (business.arrearsCents > 0)
    return failure(
      "INVALID_BUSINESS",
      "Settle business arrears before selling the business.",
    );
  if (business.inboundUnits > 0)
    return failure(
      "INVALID_OPERATION",
      "Cancel or complete inbound supply runs before selling this business.",
    );
  const definition = definitionFor(business);
  const equipmentBookValue =
    definition.fitOutCostCents +
    business.upgradeLevel * definition.upgradeCostCents;
  const equipmentProceeds = Math.floor(
    (equipmentBookValue * BUSINESS_EQUIPMENT_RESIDUAL_BPS) / 10_000,
  );
  const inventoryProceeds = business.stockCostCents;
  const totalProceeds = equipmentProceeds + inventoryProceeds;
  if (!Number.isSafeInteger(totalProceeds))
    return failure("OVERFLOW", "Business sale value exceeds safe cents.");
  let draft = state;
  const businessCashId = businessCashAccountId(business.businessId);
  const businessCash = state.accounts[businessCashId];
  if (!businessCash)
    return failure("INVALID_ACCOUNT", "Business cash account is missing.");
  if (businessCash.balanceCents > 0) {
    const transfer = recordLedgerTransaction(draft, {
      requestId: `business:sale-cash:${business.businessId}:${state.clockMinute}`,
      minute: state.clockMinute,
      cause: "business_funding",
      postings: [
        { accountId: businessCashId, deltaCents: -businessCash.balanceCents },
        {
          accountId: "account.player.cash",
          deltaCents: businessCash.balanceCents,
        },
      ],
    });
    if (!transfer.ok) return transfer;
    draft = transfer.value;
  }
  const postings = [
    ...(totalProceeds > 0
      ? [
          { accountId: "account.player.cash", deltaCents: totalProceeds },
          {
            accountId: "account.expense.business_revenue",
            deltaCents: -totalProceeds,
          },
        ]
      : []),
    {
      accountId: businessEquipmentAccountId(business.ownerId, state.playerId),
      deltaCents: -equipmentBookValue,
    },
    {
      accountId: "account.expense.business_closure",
      deltaCents: equipmentBookValue,
    },
    ...(inventoryProceeds > 0
      ? [
          {
            accountId: businessInventoryAccountId(
              business.ownerId,
              state.playerId,
            ),
            deltaCents: -inventoryProceeds,
          },
          {
            accountId: "account.expense.business_cogs",
            deltaCents: inventoryProceeds,
          },
        ]
      : []),
  ];
  const sold = recordLedgerTransaction(draft, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "business_sale",
    postings,
  });
  if (!sold.ok) return sold;
  const businesses = sold.value.businessState.businesses.map((entry) =>
    entry.businessId === business.businessId
      ? {
          ...entry,
          ownerId: "owner.market",
          status: "sold" as const,
          isOpen: false,
          stockUnits: 0,
          stockCostCents: 0,
          assignedEmployeeIds: [],
          revenueCents: entry.revenueCents + totalProceeds,
          costOfGoodsCents: entry.costOfGoodsCents + inventoryProceeds,
        }
      : entry,
  );
  return {
    ok: true,
    value: {
      ...sold.value,
      businessState: { ...sold.value.businessState, businesses },
      scheduledTasks: sold.value.scheduledTasks.filter(
        (task) =>
          !(
            (task.kind === "business_hour" &&
              task.businessId === business.businessId) ||
            (task.kind === "employee_payroll" &&
              state.workforceState.employees.some(
                (employee) =>
                  employee.employeeId === task.employeeId &&
                  employee.assignedBusinessId === business.businessId,
              ))
          ),
      ),
      workforceState: {
        ...sold.value.workforceState,
        employees: sold.value.workforceState.employees.map((employee) =>
          employee.assignedBusinessId === business.businessId
            ? { ...employee, assignedBusinessId: null, nextPayrollMinute: null }
            : employee,
        ),
      },
      managementState: {
        ...sold.value.managementState,
        policies: sold.value.managementState.policies.filter(
          (policy) => policy.businessId !== business.businessId,
        ),
        exceptions: sold.value.managementState.exceptions.map((exception) =>
          exception.businessId === business.businessId
            ? { ...exception, status: "resolved" as const }
            : exception,
        ),
      },
    },
  };
}

function commitBusinessUpdate(
  state: GameState,
  command: BusinessCommand,
  business: BusinessInstance,
  changes: Partial<BusinessInstance>,
): Result<GameState> {
  const draft: GameState = {
    ...state,
    revision: state.revision + 1,
    appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
      command.requestId,
    ]),
  };
  return updateBusiness(draft, business.businessId, changes);
}

function updateBusiness(
  state: GameState,
  businessId: string,
  changes: Partial<BusinessInstance>,
): Result<GameState> {
  const businesses = state.businessState.businesses.map((business) =>
    business.businessId === businessId ? { ...business, ...changes } : business,
  );
  return {
    ok: true,
    value: {
      ...state,
      businessState: {
        ...state.businessState,
        businesses,
        totalArrearsCents: businesses.reduce(
          (sum, business) => sum + business.arrearsCents,
          0,
        ),
      },
    },
  };
}

export function validateBusinessState(state: GameState): boolean {
  const content = new Map(
    BUSINESS_DEFINITIONS.map((definition) => [definition.id, definition]),
  );
  const businesses = state.businessState?.businesses;
  if (
    !state.businessState ||
    validateBusinessContent().length > 0 ||
    !Array.isArray(businesses) ||
    !Number.isSafeInteger(state.businessState.nextBusinessNumber) ||
    state.businessState.nextBusinessNumber < 1 ||
    !Number.isSafeInteger(state.businessState.totalArrearsCents) ||
    state.businessState.totalArrearsCents < 0
  )
    return false;
  const ids = new Set<string>();
  const activeProperties = new Set<string>();
  let equipmentValue = 0;
  let inventoryValue = 0;
  const equipmentByOwner = new Map<string, number>();
  const inventoryByOwner = new Map<string, number>();
  let arrears = 0;
  let playerArrears = 0;
  const factionArrears = new Map<string, number>();
  for (const business of businesses) {
    const businessNumber = /^business-(\d{6})$/.exec(business.businessId);
    const definition = content.get(business.definitionId);
    const propertyDefinition = propertyDefinitionForState(
      state,
      business.propertyId,
    );
    const property = state.realEstate.properties.find(
      (entry) => entry.propertyId === business.propertyId,
    );
    const lease = state.realEstate.leases.find(
      (entry) =>
        entry.propertyId === business.propertyId && entry.status === "active",
    );
    const ownerIsKnown =
      (business.status === "sold" && business.ownerId === "owner.market") ||
      business.ownerId === state.playerId ||
      state.organizationState.organizations.some(
        (organization) =>
          organization.organizationId === business.ownerId &&
          organization.kind === "faction",
      );
    const hasOccupancy =
      property?.ownerId === business.ownerId ||
      lease?.tenantId === business.ownerId;
    if (
      !definition ||
      !businessNumber ||
      Number(businessNumber[1]) >= state.businessState.nextBusinessNumber ||
      !propertyDefinition ||
      !property ||
      !ownerIsKnown ||
      (business.status === "active" && !hasOccupancy) ||
      !definition.requiredPropertyTypeIds.includes(
        propertyDefinition.propertyTypeId,
      ) ||
      ids.has(business.businessId) ||
      !business.businessId.trim() ||
      typeof business.name !== "string" ||
      business.name !== business.name.trim() ||
      business.name.length < 1 ||
      business.name.length > 40 ||
      (business.status !== "sold" && !ownerIsKnown) ||
      (business.status === "sold" && business.ownerId !== "owner.market") ||
      !["active", "closed", "sold"].includes(business.status) ||
      !Number.isSafeInteger(business.establishedMinute) ||
      business.establishedMinute < 0 ||
      business.establishedMinute > state.clockMinute ||
      typeof business.isOpen !== "boolean" ||
      !Number.isSafeInteger(business.pricePerCustomerCents) ||
      business.pricePerCustomerCents < 1 ||
      business.pricePerCustomerCents > 100_000 ||
      !Number.isSafeInteger(business.stockUnits) ||
      business.stockUnits < 0 ||
      !Number.isSafeInteger(business.stockCostCents) ||
      business.stockCostCents < 0 ||
      !Array.isArray(business.assignedEmployeeIds) ||
      new Set(business.assignedEmployeeIds).size !==
        business.assignedEmployeeIds.length ||
      business.assignedEmployeeIds.some(
        (employeeId) =>
          !state.workforceState.employees.some(
            (employee) =>
              employee.employeeId === employeeId &&
              employee.status === "active" &&
              employee.assignedBusinessId === business.businessId,
          ),
      ) ||
      !Number.isSafeInteger(business.inboundUnits) ||
      business.inboundUnits < 0 ||
      !Number.isSafeInteger(business.inboundCostCents) ||
      business.inboundCostCents < 0 ||
      business.stockUnits + business.inboundUnits >
        (BUSINESS_STORAGE_CAPACITY_UNITS[business.definitionId] ?? 0) ||
      !Number.isSafeInteger(business.staffingUnits) ||
      (business.staffingUnits !== 0 && business.staffingUnits !== 1) ||
      !Number.isSafeInteger(business.upgradeLevel) ||
      business.upgradeLevel < 0 ||
      business.upgradeLevel > BUSINESS_MAX_UPGRADE_LEVEL ||
      !Number.isSafeInteger(business.equipmentCondition) ||
      business.equipmentCondition < 0 ||
      business.equipmentCondition > 100 ||
      !Number.isSafeInteger(business.arrearsCents) ||
      business.arrearsCents < 0 ||
      !Number.isSafeInteger(business.nextTradeMinute) ||
      !Number.isSafeInteger(business.customersServed) ||
      business.customersServed < 0 ||
      !Number.isSafeInteger(business.revenueCents) ||
      business.revenueCents < 0 ||
      !Number.isSafeInteger(business.costOfGoodsCents) ||
      business.costOfGoodsCents < 0 ||
      !Number.isSafeInteger(business.operatingCostCents) ||
      business.operatingCostCents < 0 ||
      (business.status !== "active" &&
        (business.isOpen ||
          business.stockUnits !== 0 ||
          business.stockCostCents !== 0 ||
          business.inboundUnits !== 0 ||
          business.inboundCostCents !== 0 ||
          business.assignedEmployeeIds.length !== 0)) ||
      (business.status === "active" &&
        (business.nextTradeMinute <= state.clockMinute ||
          business.nextTradeMinute % MINUTES_PER_HOUR !== 0)) ||
      (business.stockUnits === 0 && business.stockCostCents !== 0) ||
      (business.stockUnits > 0 && business.stockCostCents <= 0)
    )
      return false;
    if (business.status === "active") {
      if (activeProperties.has(business.propertyId)) return false;
      activeProperties.add(business.propertyId);
      const matchingTasks = state.scheduledTasks.filter(
        (task) =>
          task.kind === "business_hour" &&
          task.businessId === business.businessId &&
          task.dueMinute === business.nextTradeMinute,
      );
      if (matchingTasks.length !== 1) return false;
      const equipment =
        definition.fitOutCostCents +
        business.upgradeLevel * definition.upgradeCostCents;
      const inventory = business.stockCostCents + business.inboundCostCents;
      equipmentValue += equipment;
      inventoryValue += inventory;
      equipmentByOwner.set(
        business.ownerId,
        (equipmentByOwner.get(business.ownerId) ?? 0) + equipment,
      );
      inventoryByOwner.set(
        business.ownerId,
        (inventoryByOwner.get(business.ownerId) ?? 0) + inventory,
      );
      if (
        !Number.isSafeInteger(equipmentValue) ||
        !Number.isSafeInteger(inventoryValue) ||
        !Number.isSafeInteger(equipmentByOwner.get(business.ownerId)) ||
        !Number.isSafeInteger(inventoryByOwner.get(business.ownerId))
      )
        return false;
    } else if (
      state.scheduledTasks.some(
        (task) =>
          task.kind === "business_hour" &&
          task.businessId === business.businessId,
      )
    ) {
      return false;
    }
    arrears += business.arrearsCents;
    if (!Number.isSafeInteger(arrears)) return false;
    if (business.ownerId === state.playerId) {
      playerArrears += business.arrearsCents;
      if (!Number.isSafeInteger(playerArrears)) return false;
    } else if (business.ownerId !== "owner.market") {
      const ownerArrears =
        (factionArrears.get(business.ownerId) ?? 0) + business.arrearsCents;
      if (!Number.isSafeInteger(ownerArrears)) return false;
      factionArrears.set(business.ownerId, ownerArrears);
    }
    ids.add(business.businessId);
  }
  return (
    arrears === state.businessState.totalArrearsCents &&
    state.accounts["account.asset.business_equipment"]?.balanceCents ===
      (equipmentByOwner.get(state.playerId) ?? 0) &&
    state.accounts["account.asset.business_inventory"]?.balanceCents ===
      (inventoryByOwner.get(state.playerId) ?? 0) &&
    state.accounts["account.player.business_arrears"]?.balanceCents ===
      -playerArrears &&
    state.organizationState.organizations
      .filter((organization) => organization.kind === "faction")
      .every((organization) => {
        const prefix =
          "account.organization." + organization.organizationId + ".";
        return (
          state.accounts[prefix + "business_arrears"]?.balanceCents ===
            -(factionArrears.get(organization.organizationId) ?? 0) &&
          state.accounts[prefix + "business_equipment"]?.balanceCents ===
            (equipmentByOwner.get(organization.organizationId) ?? 0) &&
          state.accounts[prefix + "business_inventory"]?.balanceCents ===
            (inventoryByOwner.get(organization.organizationId) ?? 0)
        );
      }) &&
    businesses.every(
      (business) =>
        Boolean(state.accounts[businessCashAccountId(business.businessId)]) &&
        state.accounts[businessCashAccountId(business.businessId)]!
          .balanceCents >= 0 &&
        (business.status === "active" ||
          state.accounts[businessCashAccountId(business.businessId)]!
            .balanceCents === 0),
    ) &&
    state.scheduledTasks.every(
      (task) =>
        task.kind !== "business_hour" ||
        businesses.some(
          (business) =>
            business.businessId === task.businessId &&
            business.status === "active" &&
            business.nextTradeMinute === task.dueMinute,
        ),
    )
  );
}

function canTrade(
  business: BusinessInstance,
  definition: (typeof BUSINESS_DEFINITIONS)[number],
  minute: number,
): boolean {
  const hour = Math.floor(minute / MINUTES_PER_HOUR) % 24;
  const withinHours =
    definition.openingHour < definition.closingHour
      ? hour >= definition.openingHour && hour < definition.closingHour
      : hour >= definition.openingHour || hour < definition.closingHour;
  return (
    business.status === "active" &&
    business.isOpen &&
    business.staffingUnits > 0 &&
    withinHours
  );
}

export function allocateWeightedDemand(
  demand: number,
  caps: number[],
  weights: number[],
): number[] {
  const allocated = caps.map(() => 0);
  let remaining = demand;
  while (remaining > 0) {
    const available = caps
      .map((cap, index) => ({ cap, index }))
      .filter(({ cap, index }) => allocated[index]! < cap);
    if (available.length === 0) break;
    const weightTotal = available.reduce(
      (sum, { index }) => sum + weights[index]!,
      0,
    );
    const shares = available.map(({ index }) => {
      const weighted = remaining * weights[index]!;
      return {
        index,
        whole: Math.floor(weighted / weightTotal),
        remainder: weighted % weightTotal,
      };
    });
    let assigned = 0;
    for (const share of shares) {
      const index = share.index;
      const amount = Math.min(caps[index]! - allocated[index]!, share.whole);
      allocated[index] = allocated[index]! + amount;
      assigned += amount;
    }
    const remainderOrder = shares
      .filter(({ index }) => allocated[index]! < caps[index]!)
      .sort(
        (left, right) =>
          right.remainder - left.remainder || left.index - right.index,
      );
    for (const { index } of remainderOrder) {
      if (remaining - assigned <= 0) break;
      if (allocated[index]! >= caps[index]!) continue;
      allocated[index] = allocated[index]! + 1;
      assigned += 1;
    }
    if (assigned === 0) break;
    remaining -= assigned;
  }
  return allocated;
}

function costForUnits(
  totalCost: number,
  totalUnits: number,
  unitsUsed: number,
): number {
  if (unitsUsed >= totalUnits) return totalCost;
  const quotient = Math.floor(totalCost / totalUnits);
  const remainder = totalCost % totalUnits;
  return (
    quotient * unitsUsed + Math.floor((remainder * unitsUsed) / totalUnits)
  );
}

function definitionFor(business: BusinessInstance) {
  return BUSINESS_DEFINITIONS.find(
    (entry) => entry.id === business.definitionId,
  )!;
}

function activeBusiness(
  state: GameState,
  id: string,
): BusinessInstance | undefined {
  return state.businessState.businesses.find(
    (entry) => entry.businessId === id && entry.status === "active",
  );
}

export function businessCashAccountId(businessId: string): string {
  return `account.business.${businessId}.cash`;
}

function businessArrearsAccountId(ownerId: string, playerId: string): string {
  return ownerId === playerId
    ? "account.player.business_arrears"
    : "account.organization." + ownerId + ".business_arrears";
}

function businessEquipmentAccountId(ownerId: string, playerId: string): string {
  return ownerId === playerId
    ? "account.asset.business_equipment"
    : "account.organization." + ownerId + ".business_equipment";
}

export function businessInventoryAccountId(
  ownerId: string,
  playerId: string,
): string {
  return ownerId === playerId
    ? "account.asset.business_inventory"
    : "account.organization." + ownerId + ".business_inventory";
}

function nextHour(minute: number): number {
  return (Math.floor(minute / MINUTES_PER_HOUR) + 1) * MINUTES_PER_HOUR;
}

function taskId(sequence: number): string {
  return `task-${sequence.toString().padStart(6, "0")}`;
}

function compareIds(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function validRequestId(id: string): boolean {
  return typeof id === "string" && id.trim().length > 0 && id.length <= 120;
}

function failure<T = never>(
  code: DomainError["code"],
  message: string,
): Result<T> {
  return { ok: false, error: { code, message } };
}
