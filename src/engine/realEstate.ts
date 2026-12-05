import {
  DISTRICT_DEFINITIONS,
  LEASE_DEPOSIT_DAYS,
  LEASE_TERM_DAYS,
  PROPERTY_DEFINITIONS,
  PROPERTY_MARKET_OWNER_ID,
  PROPERTY_RESALE_BPS,
} from "../content/city";
import { recordLedgerTransaction } from "./ledger";
import { hasAppliedRequestId } from "./workingCollections";
import { currentPropertyPriceCents } from "./marketPricing";
import { closeBusinessesForLeaseEnd } from "./businesses";
import { propertyDefinitionForState } from "./propertyCatalog";
import type {
  DomainError,
  GameState,
  PropertyCommand,
  PropertyLease,
  PropertyRentTask,
  PropertyState,
  RealEstateState,
  Result,
} from "./types";

const MINUTES_PER_DAY = 1_440;

export function initializeRealEstateState(input: {
  clockMinute: number;
  nextId: number;
}): {
  realEstate: RealEstateState;
  nextId: number;
  scheduledTasks: PropertyRentTask[];
} {
  const properties: PropertyState[] = PROPERTY_DEFINITIONS.map(
    (definition) => ({
      propertyId: definition.id,
      ownerId: definition.initialOwnerId,
      forSale: definition.initiallyForSale,
      forLease: definition.initiallyForLease,
      bookValueCents: 0,
      developedTypeId: null,
    }),
  );
  const leases: PropertyLease[] = [];
  const scheduledTasks: PropertyRentTask[] = [];
  let nextId = input.nextId;
  const nextRentMinute = input.clockMinute + MINUTES_PER_DAY;
  if (!Number.isSafeInteger(nextRentMinute))
    throw new RangeError(
      "Initial property rent time exceeds safe game minutes.",
    );

  for (const definition of PROPERTY_DEFINITIONS) {
    if (!definition.initialTenant) continue;
    const tenant = definition.initialTenant;
    const endsAtMinute = input.clockMinute + tenant.termDays * MINUTES_PER_DAY;
    if (!Number.isSafeInteger(endsAtMinute))
      throw new RangeError("Initial lease term exceeds safe game minutes.");
    const lease: PropertyLease = {
      leaseId: tenant.leaseId,
      propertyId: definition.id,
      landlordId: definition.initialOwnerId,
      tenantId: tenant.tenantId,
      tenantName: tenant.tenantName,
      dailyRentCents: tenant.dailyRentCents,
      startedMinute: input.clockMinute,
      endsAtMinute,
      nextRentMinute,
      depositHeldCents: 0,
      arrearsCents: 0,
      status: "active",
    };
    leases.push(lease);
    scheduledTasks.push({
      id: taskId(nextId++),
      dueMinute: lease.nextRentMinute,
      phase: 2,
      kind: "property_rent",
      leaseId: lease.leaseId,
    });
  }
  return {
    realEstate: { properties, leases, arrearsCents: 0 },
    nextId,
    scheduledTasks,
  };
}

export function executePropertyCommand(
  state: GameState,
  command: PropertyCommand,
): Result<GameState> {
  if (!validRequestId(command.requestId))
    return failure(
      "INVALID_REQUEST_ID",
      "Request ID must contain 1–120 characters.",
    );
  if (hasAppliedRequestId(state.appliedRequestIds, command.requestId))
    return failure("DUPLICATE_REQUEST", "Request ID has already been applied.");
  if (command.type === "buyProperty") return buyProperty(state, command);
  if (command.type === "sellProperty") return sellProperty(state, command);
  if (command.type === "leaseProperty") return leaseProperty(state, command);
  return payPropertyArrears(state, command);
}

export function executeFactionPropertyPurchase(
  state: GameState,
  command: Extract<PropertyCommand, { type: "buyProperty" }>,
  organizationId: string,
): Result<GameState> {
  if (!validRequestId(command.requestId))
    return failure(
      "INVALID_REQUEST_ID",
      "Request ID must contain 1–120 characters.",
    );
  if (hasAppliedRequestId(state.appliedRequestIds, command.requestId))
    return failure("DUPLICATE_REQUEST", "Request ID has already been applied.");
  return buyProperty(state, command, organizationId);
}

export function settlePropertyRentTask(
  state: GameState,
  task: PropertyRentTask,
): Result<GameState> {
  const lease = state.realEstate.leases.find(
    (entry) => entry.leaseId === task.leaseId,
  );
  if (
    !lease ||
    lease.status !== "active" ||
    lease.nextRentMinute !== task.dueMinute
  )
    return failure(
      "INVALID_TASK",
      `Property rent task ${task.id} has no matching active lease.`,
    );

  let draft = state;
  let leaseArrears = lease.arrearsCents;
  let totalArrears = state.realEstate.arrearsCents;
  const rentRequestId = `property:rent:${lease.leaseId}:${task.dueMinute}`;
  const cash = state.accounts["account.player.cash"];
  if (!cash)
    return failure("INVALID_ACCOUNT", "Player cash account is missing.");

  if (lease.tenantId === state.playerId) {
    const isPaid = cash.balanceCents >= lease.dailyRentCents;
    const postings = isPaid
      ? [
          {
            accountId: "account.player.cash",
            deltaCents: -lease.dailyRentCents,
          },
          {
            accountId: "account.expense.property_rent",
            deltaCents: lease.dailyRentCents,
          },
        ]
      : [
          {
            accountId: "account.player.property_arrears",
            deltaCents: -lease.dailyRentCents,
          },
          {
            accountId: "account.expense.property_rent",
            deltaCents: lease.dailyRentCents,
          },
        ];
    const posted = recordLedgerTransaction(state, {
      requestId: rentRequestId,
      minute: task.dueMinute,
      cause: isPaid ? "property_rent" : "property_rent_arrear",
      postings,
    });
    if (!posted.ok) return posted;
    draft = posted.value;
    if (!isPaid) {
      if (
        !Number.isSafeInteger(leaseArrears + lease.dailyRentCents) ||
        !Number.isSafeInteger(totalArrears + lease.dailyRentCents)
      )
        return failure("OVERFLOW", "Property rent arrears exceed safe cents.");
      leaseArrears += lease.dailyRentCents;
      totalArrears += lease.dailyRentCents;
    }
  } else if (lease.landlordId === state.playerId) {
    const posted = recordLedgerTransaction(state, {
      requestId: rentRequestId,
      minute: task.dueMinute,
      cause: "property_rent_income",
      postings: [
        {
          accountId: "account.external.world",
          deltaCents: -lease.dailyRentCents,
        },
        {
          accountId: "account.player.cash",
          deltaCents: lease.dailyRentCents,
        },
      ],
    });
    if (!posted.ok) return posted;
    draft = posted.value;
  }

  if (task.dueMinute >= lease.endsAtMinute) {
    draft = {
      ...draft,
      realEstate: {
        ...draft.realEstate,
        arrearsCents: totalArrears,
        leases: draft.realEstate.leases.map((entry) =>
          entry.leaseId === lease.leaseId
            ? { ...entry, arrearsCents: leaseArrears }
            : entry,
        ),
      },
    };
    const depositSettlement = settleDeposit(draft, lease, leaseArrears);
    if (!depositSettlement.ok) return depositSettlement;
    draft = depositSettlement.value.state;
    leaseArrears = depositSettlement.value.leaseArrears;
    totalArrears = depositSettlement.value.totalArrears;
    const ended: GameState = {
      ...draft,
      revision: state.revision + 1,
      realEstate: {
        ...draft.realEstate,
        arrearsCents: totalArrears,
        leases: draft.realEstate.leases.map((entry) =>
          entry.leaseId === lease.leaseId
            ? {
                ...entry,
                status: "ended",
                nextRentMinute: task.dueMinute,
                depositHeldCents: 0,
                arrearsCents: leaseArrears,
              }
            : entry,
        ),
        properties: draft.realEstate.properties.map((entry) =>
          entry.propertyId === lease.propertyId &&
          entry.ownerId !== state.playerId
            ? { ...entry, forSale: true, forLease: true }
            : entry,
        ),
      },
    };
    return closeBusinessesForLeaseEnd(ended, lease.propertyId, task.dueMinute);
  }

  const nextRentMinute = task.dueMinute + MINUTES_PER_DAY;
  if (!Number.isSafeInteger(nextRentMinute))
    return failure("OVERFLOW", "Next property rent time exceeds safe minutes.");
  const nextTask: PropertyRentTask = {
    id: taskId(draft.nextId),
    dueMinute: nextRentMinute,
    phase: task.phase,
    kind: "property_rent",
    leaseId: lease.leaseId,
  };
  return {
    ok: true,
    value: {
      ...draft,
      revision: state.revision + 1,
      nextId: draft.nextId + 1,
      realEstate: {
        ...draft.realEstate,
        arrearsCents: totalArrears,
        leases: draft.realEstate.leases.map((entry) =>
          entry.leaseId === lease.leaseId
            ? {
                ...entry,
                nextRentMinute,
                arrearsCents: leaseArrears,
              }
            : entry,
        ),
      },
      scheduledTasks: [...draft.scheduledTasks, nextTask],
    },
  };
}

function buyProperty(
  state: GameState,
  command: Extract<PropertyCommand, { type: "buyProperty" }>,
  buyerOrganizationId?: string,
): Result<GameState> {
  const definition = propertyDefinitionForState(state, command.propertyId);
  const property = state.realEstate.properties.find(
    (entry) => entry.propertyId === command.propertyId,
  );
  if (!definition || !property)
    return failure("INVALID_PROPERTY", "Property listing was not found.");
  const organization = buyerOrganizationId
    ? state.organizationState.organizations.find(
        (entry) =>
          entry.organizationId === buyerOrganizationId &&
          entry.kind === "faction" &&
          entry.status === "active",
      )
    : undefined;
  const buyerId = organization?.organizationId ?? state.playerId;
  const access = organization
    ? undefined
    : districtAccessError(definition.districtId);
  if (access) return failure("INVALID_PROPERTY", access);
  const assetAccountId =
    organization?.propertyAssetAccountId ?? "account.asset.properties";
  if (
    (buyerOrganizationId && !organization) ||
    !property.forSale ||
    property.ownerId === buyerId
  )
    return failure(
      "INVALID_PROPERTY",
      "This property is not available for purchase.",
    );
  const buyerCashAccountId =
    organization?.treasuryAccountId ?? "account.player.cash";
  const cash = state.accounts[buyerCashAccountId];
  if (!cash)
    return failure("INVALID_ACCOUNT", "Player cash account is missing.");
  const priceCents = currentPropertyPriceCents(state, definition);
  if (cash.balanceCents < priceCents)
    return failure(
      "INSUFFICIENT_FUNDS",
      "There is not enough available cash for this property.",
    );

  const posted = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "property_purchase",
    postings: [
      {
        accountId: buyerCashAccountId,
        deltaCents: -priceCents,
      },
      {
        accountId: assetAccountId,
        deltaCents: priceCents,
      },
    ],
  });
  if (!posted.ok) return posted;
  return {
    ok: true,
    value: {
      ...posted.value,
      realEstate: {
        ...posted.value.realEstate,
        properties: posted.value.realEstate.properties.map((entry) =>
          entry.propertyId === command.propertyId
            ? {
                ...entry,
                ownerId: buyerId,
                forSale: false,
                forLease: false,
                bookValueCents: priceCents,
              }
            : entry,
        ),
        leases: posted.value.realEstate.leases.map((entry) =>
          entry.propertyId === command.propertyId && entry.status === "active"
            ? { ...entry, landlordId: buyerId }
            : entry,
        ),
      },
      rivalEconomyState: {
        ...posted.value.rivalEconomyState,
        districtAssetPriceBps: {
          ...posted.value.rivalEconomyState.districtAssetPriceBps,
          [definition.districtId]: Math.min(
            15_000,
            (posted.value.rivalEconomyState.districtAssetPriceBps[
              definition.districtId
            ] ?? 10_000) + 100,
          ),
        },
      },
    },
  };
}

function sellProperty(
  state: GameState,
  command: Extract<PropertyCommand, { type: "sellProperty" }>,
): Result<GameState> {
  const property = state.realEstate.properties.find(
    (entry) => entry.propertyId === command.propertyId,
  );
  if (
    state.businessState.businesses.some(
      (business) =>
        business.propertyId === command.propertyId &&
        business.status === "active",
    )
  )
    return failure(
      "INVALID_PROPERTY",
      "Close the active business before selling its property.",
    );
  if (
    state.territoryState.developmentProjects.some(
      (project) =>
        project.propertyId === command.propertyId &&
        project.status === "building",
    )
  )
    return failure(
      "INVALID_PROPERTY",
      "A property cannot be sold while construction funds are reserved.",
    );
  if (!property || property.ownerId !== state.playerId)
    return failure("INVALID_PROPERTY", "Only a property you own can be sold.");
  if (!Number.isSafeInteger(property.bookValueCents * PROPERTY_RESALE_BPS))
    return failure("OVERFLOW", "Property resale value exceeds safe cents.");
  const proceedsCents = Math.floor(
    (property.bookValueCents * PROPERTY_RESALE_BPS) / 10_000,
  );
  const lossCents = property.bookValueCents - proceedsCents;
  const posted = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "property_sale",
    postings: [
      { accountId: "account.player.cash", deltaCents: proceedsCents },
      {
        accountId: "account.asset.properties",
        deltaCents: -property.bookValueCents,
      },
      {
        accountId: "account.expense.property_sale_loss",
        deltaCents: lossCents,
      },
    ],
  });
  if (!posted.ok) return posted;
  const activeLease = state.realEstate.leases.some(
    (lease) =>
      lease.propertyId === command.propertyId && lease.status === "active",
  );
  return {
    ok: true,
    value: {
      ...posted.value,
      realEstate: {
        ...posted.value.realEstate,
        properties: posted.value.realEstate.properties.map((entry) =>
          entry.propertyId === command.propertyId
            ? {
                ...entry,
                ownerId: PROPERTY_MARKET_OWNER_ID,
                forSale: true,
                forLease: !activeLease,
                bookValueCents: 0,
              }
            : entry,
        ),
        leases: posted.value.realEstate.leases.map((entry) =>
          entry.propertyId === command.propertyId && entry.status === "active"
            ? { ...entry, landlordId: PROPERTY_MARKET_OWNER_ID }
            : entry,
        ),
      },
    },
  };
}

function leaseProperty(
  state: GameState,
  command: Extract<PropertyCommand, { type: "leaseProperty" }>,
): Result<GameState> {
  const definition = propertyDefinitionForState(state, command.propertyId);
  const property = state.realEstate.properties.find(
    (entry) => entry.propertyId === command.propertyId,
  );
  if (!definition || !property)
    return failure("INVALID_PROPERTY", "Property listing was not found.");
  const access = districtAccessError(definition.districtId);
  if (access) return failure("INVALID_PROPERTY", access);
  if (
    !property.forLease ||
    property.ownerId === state.playerId ||
    state.realEstate.leases.some(
      (lease) =>
        lease.propertyId === command.propertyId && lease.status === "active",
    )
  )
    return failure(
      "INVALID_LEASE",
      "This property is occupied or unavailable for lease.",
    );
  const depositCents = definition.dailyRentCents * LEASE_DEPOSIT_DAYS;
  const endsAtMinute = state.clockMinute + LEASE_TERM_DAYS * MINUTES_PER_DAY;
  const nextRentMinute = state.clockMinute + MINUTES_PER_DAY;
  if (
    !Number.isSafeInteger(depositCents) ||
    !Number.isSafeInteger(endsAtMinute) ||
    !Number.isSafeInteger(nextRentMinute) ||
    nextRentMinute > endsAtMinute
  )
    return failure("OVERFLOW", "Lease terms exceed safe integer limits.");
  const cash = state.accounts["account.player.cash"];
  if (!cash)
    return failure("INVALID_ACCOUNT", "Player cash account is missing.");
  if (cash.balanceCents < depositCents)
    return failure(
      "INSUFFICIENT_FUNDS",
      "There is not enough available cash for the refundable lease deposit.",
    );

  const posted = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "property_lease_deposit",
    postings: [
      { accountId: "account.player.cash", deltaCents: -depositCents },
      { accountId: "account.asset.lease_deposits", deltaCents: depositCents },
    ],
  });
  if (!posted.ok) return posted;
  const leaseId = entityId("lease", posted.value.nextId);
  const rentTask: PropertyRentTask = {
    id: taskId(posted.value.nextId + 1),
    dueMinute: nextRentMinute,
    phase: 2,
    kind: "property_rent",
    leaseId,
  };
  const lease: PropertyLease = {
    leaseId,
    propertyId: command.propertyId,
    landlordId: property.ownerId,
    tenantId: state.playerId,
    tenantName: state.personal.playerName,
    dailyRentCents: definition.dailyRentCents,
    startedMinute: state.clockMinute,
    endsAtMinute,
    nextRentMinute,
    depositHeldCents: depositCents,
    arrearsCents: 0,
    status: "active",
  };
  return {
    ok: true,
    value: {
      ...posted.value,
      nextId: posted.value.nextId + 2,
      realEstate: {
        ...posted.value.realEstate,
        properties: posted.value.realEstate.properties.map((entry) =>
          entry.propertyId === command.propertyId
            ? { ...entry, forSale: false, forLease: false }
            : entry,
        ),
        leases: [...posted.value.realEstate.leases, lease],
      },
      scheduledTasks: [...posted.value.scheduledTasks, rentTask],
    },
  };
}

function payPropertyArrears(
  state: GameState,
  command: Extract<PropertyCommand, { type: "payPropertyArrears" }>,
): Result<GameState> {
  if (
    !Number.isSafeInteger(command.amountCents) ||
    command.amountCents <= 0 ||
    command.amountCents > state.realEstate.arrearsCents
  )
    return failure(
      "INVALID_AMOUNT",
      "Payment must be within property rent arrears.",
    );
  const cash = state.accounts["account.player.cash"];
  if (!cash)
    return failure("INVALID_ACCOUNT", "Player cash account is missing.");
  if (cash.balanceCents < command.amountCents)
    return failure(
      "INSUFFICIENT_FUNDS",
      "There is not enough cash to pay property rent arrears.",
    );
  const posted = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "property_arrears_payment",
    postings: [
      { accountId: "account.player.cash", deltaCents: -command.amountCents },
      {
        accountId: "account.player.property_arrears",
        deltaCents: command.amountCents,
      },
    ],
  });
  if (!posted.ok) return posted;
  let remaining = command.amountCents;
  const leases = [...posted.value.realEstate.leases]
    .sort(
      (left, right) =>
        left.startedMinute - right.startedMinute ||
        compareIds(left.leaseId, right.leaseId),
    )
    .map((lease) => {
      const paid = Math.min(remaining, lease.arrearsCents);
      remaining -= paid;
      return { ...lease, arrearsCents: lease.arrearsCents - paid };
    });
  return {
    ok: true,
    value: {
      ...posted.value,
      realEstate: {
        ...posted.value.realEstate,
        arrearsCents: state.realEstate.arrearsCents - command.amountCents,
        leases,
      },
    },
  };
}

function settleDeposit(
  state: GameState,
  lease: PropertyLease,
  arrearsCents: number,
): Result<{ state: GameState; leaseArrears: number; totalArrears: number }> {
  let draft = state;
  let leaseArrears = arrearsCents;
  let totalArrears = state.realEstate.arrearsCents;
  if (lease.tenantId !== state.playerId || lease.depositHeldCents === 0)
    return {
      ok: true,
      value: { state: draft, leaseArrears, totalArrears },
    };

  const offsetCents = Math.min(lease.depositHeldCents, leaseArrears);
  if (offsetCents > 0) {
    const offset = recordLedgerTransaction(draft, {
      requestId: `property:deposit-offset:${lease.leaseId}`,
      minute: lease.endsAtMinute,
      cause: "property_deposit_offset",
      postings: [
        {
          accountId: "account.asset.lease_deposits",
          deltaCents: -offsetCents,
        },
        {
          accountId: "account.player.property_arrears",
          deltaCents: offsetCents,
        },
      ],
    });
    if (!offset.ok) return offset;
    draft = offset.value;
    leaseArrears -= offsetCents;
    totalArrears -= offsetCents;
  }
  const refundCents = lease.depositHeldCents - offsetCents;
  if (refundCents > 0) {
    const refund = recordLedgerTransaction(draft, {
      requestId: `property:deposit-refund:${lease.leaseId}`,
      minute: lease.endsAtMinute,
      cause: "property_deposit_refund",
      postings: [
        {
          accountId: "account.asset.lease_deposits",
          deltaCents: -refundCents,
        },
        { accountId: "account.player.cash", deltaCents: refundCents },
      ],
    });
    if (!refund.ok) return refund;
    draft = refund.value;
  }
  return { ok: true, value: { state: draft, leaseArrears, totalArrears } };
}

function districtAccessError(districtId: string): string | undefined {
  const district = DISTRICT_DEFINITIONS.find(
    (entry) => entry.id === districtId,
  );
  if (!district) return "The property's district is missing from city content.";
  if (!district.initiallyAccessible)
    return district.lockedReason ?? "This district is locked.";
  return undefined;
}

function taskId(sequence: number): string {
  return `task-${sequence.toString().padStart(6, "0")}`;
}

function entityId(kind: string, sequence: number): string {
  return `${kind}-${sequence.toString().padStart(6, "0")}`;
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
