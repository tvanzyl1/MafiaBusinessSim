import {
  DISTRICT_DEFINITIONS,
  LEASE_DEPOSIT_DAYS,
  LEASE_TERM_DAYS,
  PROPERTY_DEFINITIONS,
  PROPERTY_MARKET_OWNER_ID,
  PROPERTY_RESALE_BPS,
} from "../content/city";
import {
  PROPERTY_REPAIR_COST_PER_POINT_CENTS,
  PROPERTY_RENT_CLAIM_DELAY_DAYS,
  PROPERTY_RENT_CLAIM_FEE_CENTS,
  RENTAL_TENANT_PROFILES,
  validatePropertyPortfolioContent,
} from "../content/propertyPortfolio";
import { recordLedgerTransaction } from "./ledger";
import {
  appendAppliedRequestIds,
  hasAppliedRequestId,
} from "./workingCollections";
import {
  currentOwnedPropertyValueCents,
  currentPropertyPriceCents,
} from "./marketPricing";
import { nextUint32 } from "./rng";
import { closeBusinessesForLeaseEnd } from "./businesses";
import { propertyDefinitionForState } from "./propertyCatalog";
import type {
  DomainError,
  GameState,
  PropertyCommand,
  PropertyLease,
  PropertyRentTask,
  PropertyRentClaimTask,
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
      condition: 100,
      purchaseMarketIndexBps: 10_000,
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
      tenantProfileId: null,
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
    realEstate: {
      properties,
      leases,
      arrearsCents: 0,
      rentReceivablesCents: 0,
      rentClaims: [],
    },
    nextId,
    scheduledTasks,
  };
}

export function executePropertyCommand(
  state: GameState,
  command: PropertyCommand,
): Result<GameState> {
  if (validatePropertyPortfolioContent().length > 0)
    return failure(
      "INVALID_OPERATION",
      "Property portfolio tuning is invalid.",
    );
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
  if (command.type === "payPropertyArrears")
    return payPropertyArrears(state, command);
  if (command.type === "listOwnedProperty")
    return listOwnedProperty(state, command);
  if (command.type === "leaseToTenant") return leaseToTenant(state, command);
  if (command.type === "occupyOwnedProperty")
    return occupyOwnedProperty(state, command);
  if (command.type === "leaveOwnedHome") return leaveOwnedHome(state, command);
  if (command.type === "repairProperty") return repairProperty(state, command);
  return filePropertyRentClaim(state, command);
}

export function playerLeaseAvailability(
  state: GameState,
  propertyId: string,
): { available: boolean; reason?: string; rivalFactionOwned: boolean } {
  const definition = propertyDefinitionForState(state, propertyId);
  const property = state.realEstate.properties.find(
    (entry) => entry.propertyId === propertyId,
  );
  if (!definition || !property)
    return {
      available: false,
      reason: "Property listing was not found.",
      rivalFactionOwned: false,
    };

  const organization = state.organizationState.organizations.find(
    (entry) => entry.organizationId === property.ownerId,
  );
  const rivalFactionOwned = organization?.kind === "faction";
  const district = DISTRICT_DEFINITIONS.find(
    (entry) => entry.id === definition.districtId,
  );
  if (!district)
    return {
      available: false,
      reason: "The property's district is missing from city content.",
      rivalFactionOwned,
    };
  if (!district.initiallyAccessible)
    return {
      available: false,
      reason: district.lockedReason ?? "This district is locked.",
      rivalFactionOwned,
    };
  if (property.ownerId === state.playerId)
    return {
      available: false,
      reason: "You own this property.",
      rivalFactionOwned,
    };
  const activeLease = state.realEstate.leases.find(
    (lease) => lease.propertyId === propertyId && lease.status === "active",
  );
  if (activeLease)
    return {
      available: false,
      reason:
        "Not available for lease while occupied by " +
        activeLease.tenantName +
        ".",
      rivalFactionOwned,
    };
  const activeBusiness = state.businessState.businesses.find(
    (business) =>
      business.propertyId === propertyId && business.status === "active",
  );
  if (activeBusiness)
    return {
      available: false,
      reason: "An active business occupies this property.",
      rivalFactionOwned,
    };
  const developmentProject = state.territoryState.developmentProjects.find(
    (project) =>
      project.propertyId === propertyId && project.status === "building",
  );
  if (developmentProject)
    return {
      available: false,
      reason: "Construction reserves this property until it is complete.",
      rivalFactionOwned,
    };
  if (organization?.basePropertyId === propertyId)
    return {
      available: false,
      reason: "This property is reserved as its owner's headquarters.",
      rivalFactionOwned,
    };

  if (rivalFactionOwned) {
    if (!organization || organization.status !== "active")
      return {
        available: false,
        reason:
          "This faction is no longer active, so its property is unavailable for lease.",
        rivalFactionOwned,
      };
    if (
      state.personal.difficulty !== "casual" &&
      state.personal.difficulty !== "standard"
    )
      return {
        available: false,
        reason:
          "Leasing rival-faction property is available on Casual and Standard difficulty only.",
        rivalFactionOwned,
      };
    return { available: true, rivalFactionOwned };
  }

  if (!property.forLease)
    return {
      available: false,
      reason: "The owner has not listed this property for lease.",
      rivalFactionOwned,
    };
  return { available: true, rivalFactionOwned };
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

function listOwnedProperty(
  state: GameState,
  command: Extract<PropertyCommand, { type: "listOwnedProperty" }>,
): Result<GameState> {
  const definition = propertyDefinitionForState(state, command.propertyId);
  const property = state.realEstate.properties.find(
    (entry) => entry.propertyId === command.propertyId,
  );
  if (!definition || !property || property.ownerId !== state.playerId)
    return failure("INVALID_PROPERTY", "Only your own property can be listed.");
  if (command.listed) {
    if (state.personal.homePropertyId === command.propertyId)
      return failure("INVALID_PROPERTY", "Move out before listing your home.");
    if (
      state.realEstate.leases.some(
        (lease) =>
          lease.propertyId === command.propertyId && lease.status === "active",
      ) ||
      state.businessState.businesses.some(
        (business) =>
          business.propertyId === command.propertyId &&
          business.status === "active",
      ) ||
      state.territoryState.developmentProjects.some(
        (project) =>
          project.propertyId === command.propertyId &&
          project.status === "building",
      )
    )
      return failure(
        "INVALID_PROPERTY",
        "Occupied or developing property cannot be listed for rent.",
      );
  }
  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
        command.requestId,
      ]),
      realEstate: {
        ...state.realEstate,
        properties: state.realEstate.properties.map((entry) =>
          entry.propertyId === command.propertyId
            ? { ...entry, forLease: command.listed }
            : entry,
        ),
      },
    },
  };
}

function leaseToTenant(
  state: GameState,
  command: Extract<PropertyCommand, { type: "leaseToTenant" }>,
): Result<GameState> {
  const definition = propertyDefinitionForState(state, command.propertyId);
  const property = state.realEstate.properties.find(
    (entry) => entry.propertyId === command.propertyId,
  );
  const profile = RENTAL_TENANT_PROFILES.find(
    (entry) => entry.id === command.tenantProfileId,
  );
  if (
    !definition ||
    !property ||
    property.ownerId !== state.playerId ||
    !property.forLease ||
    !profile
  )
    return failure(
      "INVALID_PROPERTY",
      "Choose an eligible listed property and a known tenant.",
    );
  if (
    state.personal.homePropertyId === command.propertyId ||
    state.realEstate.leases.some(
      (lease) =>
        lease.propertyId === command.propertyId && lease.status === "active",
    ) ||
    state.businessState.businesses.some(
      (business) =>
        business.propertyId === command.propertyId &&
        business.status === "active",
    ) ||
    state.territoryState.developmentProjects.some(
      (project) =>
        project.propertyId === command.propertyId &&
        project.status === "building",
    )
  )
    return failure(
      "INVALID_PROPERTY",
      "This property is already occupied or reserved.",
    );
  const rentBig =
    (BigInt(definition.dailyRentCents) * BigInt(profile.rentMultiplierBps)) /
    10_000n;
  if (rentBig <= 0n || rentBig > BigInt(Number.MAX_SAFE_INTEGER))
    return failure("OVERFLOW", "Tenant rent exceeds safe integer cents.");
  const dailyRentCents = Number(rentBig);
  const depositCents = dailyRentCents * LEASE_DEPOSIT_DAYS;
  const endsAtMinute = state.clockMinute + LEASE_TERM_DAYS * MINUTES_PER_DAY;
  const nextRentMinute = state.clockMinute + MINUTES_PER_DAY;
  if (
    !Number.isSafeInteger(depositCents) ||
    !Number.isSafeInteger(endsAtMinute) ||
    !Number.isSafeInteger(nextRentMinute)
  )
    return failure("OVERFLOW", "Lease terms exceed safe integer limits.");
  const posted = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "property_tenant_deposit",
    postings: [
      {
        accountId: "account.asset.property_tenant_deposit_escrow",
        deltaCents: depositCents,
      },
      {
        accountId: "account.liability.property_tenant_deposits",
        deltaCents: -depositCents,
      },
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
    landlordId: state.playerId,
    tenantId: profile.id,
    tenantName: profile.name,
    tenantProfileId: profile.id,
    dailyRentCents,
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
            ? { ...entry, forLease: false }
            : entry,
        ),
        leases: [...posted.value.realEstate.leases, lease],
      },
      scheduledTasks: [...posted.value.scheduledTasks, rentTask],
    },
  };
}

function occupyOwnedProperty(
  state: GameState,
  command: Extract<PropertyCommand, { type: "occupyOwnedProperty" }>,
): Result<GameState> {
  const definition = propertyDefinitionForState(state, command.propertyId);
  const property = state.realEstate.properties.find(
    (entry) => entry.propertyId === command.propertyId,
  );
  if (
    !definition ||
    !property ||
    property.ownerId !== state.playerId ||
    definition.propertyTypeId !== "property-type.residential"
  )
    return failure(
      "INVALID_PROPERTY",
      "Choose a residential property you own.",
    );
  if (
    state.realEstate.leases.some(
      (lease) =>
        lease.propertyId === command.propertyId && lease.status === "active",
    ) ||
    state.businessState.businesses.some(
      (business) =>
        business.propertyId === command.propertyId &&
        business.status === "active",
    ) ||
    state.territoryState.developmentProjects.some(
      (project) =>
        project.propertyId === command.propertyId &&
        project.status === "building",
    )
  )
    return failure(
      "INVALID_PROPERTY",
      "An occupied or developing property cannot be your home.",
    );
  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
        command.requestId,
      ]),
      personal: { ...state.personal, homePropertyId: command.propertyId },
      realEstate: {
        ...state.realEstate,
        properties: state.realEstate.properties.map((entry) =>
          entry.propertyId === command.propertyId
            ? { ...entry, forLease: false }
            : entry,
        ),
      },
    },
  };
}

function leaveOwnedHome(
  state: GameState,
  command: Extract<PropertyCommand, { type: "leaveOwnedHome" }>,
): Result<GameState> {
  if (!state.personal.homePropertyId)
    return failure(
      "INVALID_PROPERTY",
      "You are not living in an owned property.",
    );
  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
        command.requestId,
      ]),
      personal: { ...state.personal, homePropertyId: null },
    },
  };
}

function repairProperty(
  state: GameState,
  command: Extract<PropertyCommand, { type: "repairProperty" }>,
): Result<GameState> {
  const property = state.realEstate.properties.find(
    (entry) => entry.propertyId === command.propertyId,
  );
  if (!property || property.ownerId !== state.playerId)
    return failure(
      "INVALID_PROPERTY",
      "Only your own property can be repaired.",
    );
  if (property.condition >= 100)
    return failure(
      "INVALID_PROPERTY",
      "This property is already in full condition.",
    );
  const costCents =
    (100 - property.condition) * PROPERTY_REPAIR_COST_PER_POINT_CENTS;
  const cash = state.accounts["account.player.cash"];
  if (!cash || cash.balanceCents < costCents)
    return failure(
      "INSUFFICIENT_FUNDS",
      "There is not enough cash for property repairs.",
    );
  const posted = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "property_maintenance",
    postings: [
      { accountId: "account.player.cash", deltaCents: -costCents },
      {
        accountId: "account.expense.property_maintenance",
        deltaCents: costCents,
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
            ? { ...entry, condition: 100 }
            : entry,
        ),
      },
    },
  };
}

function filePropertyRentClaim(
  state: GameState,
  command: Extract<PropertyCommand, { type: "filePropertyRentClaim" }>,
): Result<GameState> {
  const lease = state.realEstate.leases.find(
    (entry) => entry.leaseId === command.leaseId,
  );
  if (
    !lease ||
    lease.landlordId !== state.playerId ||
    lease.arrearsCents <= 0 ||
    state.realEstate.rentClaims.some(
      (claim) => claim.leaseId === lease.leaseId && claim.status === "open",
    )
  )
    return failure(
      "INVALID_LEASE",
      "No actionable rent arrears were found for this tenant.",
    );
  const cash = state.accounts["account.player.cash"];
  if (!cash || cash.balanceCents < PROPERTY_RENT_CLAIM_FEE_CENTS)
    return failure(
      "INSUFFICIENT_FUNDS",
      "There is not enough cash to file the rent claim.",
    );
  const dueMinute =
    state.clockMinute + PROPERTY_RENT_CLAIM_DELAY_DAYS * MINUTES_PER_DAY;
  if (!Number.isSafeInteger(dueMinute))
    return failure(
      "OVERFLOW",
      "Rent claim resolution time exceeds safe game minutes.",
    );
  const posted = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "property_rent_claim_fee",
    postings: [
      {
        accountId: "account.player.cash",
        deltaCents: -PROPERTY_RENT_CLAIM_FEE_CENTS,
      },
      {
        accountId: "account.expense.property_legal",
        deltaCents: PROPERTY_RENT_CLAIM_FEE_CENTS,
      },
    ],
  });
  if (!posted.ok) return posted;
  const claimId = entityId("rent-claim", posted.value.nextId);
  const claimTask: PropertyRentClaimTask = {
    id: taskId(posted.value.nextId + 1),
    dueMinute,
    phase: 2,
    kind: "property_rent_claim_resolution",
    claimId,
  };
  return {
    ok: true,
    value: {
      ...posted.value,
      nextId: posted.value.nextId + 2,
      realEstate: {
        ...posted.value.realEstate,
        rentClaims: [
          ...posted.value.realEstate.rentClaims,
          {
            claimId,
            leaseId: lease.leaseId,
            amountCents: lease.arrearsCents,
            filedMinute: state.clockMinute,
            dueMinute,
            status: "open",
            outcome: null,
          },
        ],
      },
      scheduledTasks: [...posted.value.scheduledTasks, claimTask],
    },
  };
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
  let rentReceivablesCents = state.realEstate.rentReceivablesCents;
  let rng = state.rng;
  const rentRequestId = `property:rent:${lease.leaseId}:${task.dueMinute}`;
  const cash = state.accounts["account.player.cash"];
  if (!cash)
    return failure("INVALID_ACCOUNT", "Player cash account is missing.");

  if (lease.tenantId === state.playerId) {
    const isPaid = cash.balanceCents >= lease.dailyRentCents;
    const landlord = state.organizationState.organizations.find(
      (organization) =>
        organization.organizationId === lease.landlordId &&
        organization.kind === "faction",
    );
    const postings: { accountId: string; deltaCents: number }[] = isPaid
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
    if (isPaid && landlord)
      postings.push(
        {
          accountId: landlord.treasuryAccountId,
          deltaCents: lease.dailyRentCents,
        },
        {
          accountId: "account.external.world",
          deltaCents: -lease.dailyRentCents,
        },
      );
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
    const tenantProfile = RENTAL_TENANT_PROFILES.find(
      (entry) => entry.id === lease.tenantProfileId,
    );
    let missed = false;
    if (tenantProfile && tenantProfile.missedRentChanceBps > 0) {
      const draw = nextUint32(rng);
      rng = draw.rng;
      missed = draw.value % 10_000 < tenantProfile.missedRentChanceBps;
    }
    const posted = recordLedgerTransaction(
      { ...state, rng },
      {
        requestId: rentRequestId,
        minute: task.dueMinute,
        cause: missed ? "property_rent_arrear" : "property_rent_income",
        postings: missed
          ? [
              {
                accountId: "account.external.world",
                deltaCents: -lease.dailyRentCents,
              },
              {
                accountId: "account.asset.property_rent_receivable",
                deltaCents: lease.dailyRentCents,
              },
            ]
          : [
              {
                accountId: "account.external.world",
                deltaCents: -lease.dailyRentCents,
              },
              {
                accountId: "account.player.cash",
                deltaCents: lease.dailyRentCents,
              },
            ],
      },
    );
    if (!posted.ok) return posted;
    draft = posted.value;
    if (missed) {
      leaseArrears += lease.dailyRentCents;
      rentReceivablesCents += lease.dailyRentCents;
      if (
        !Number.isSafeInteger(leaseArrears) ||
        !Number.isSafeInteger(rentReceivablesCents)
      )
        return failure("OVERFLOW", "Unpaid tenant rent exceeds safe cents.");
    }
  }

  if (task.dueMinute >= lease.endsAtMinute) {
    draft = {
      ...draft,
      realEstate: {
        ...draft.realEstate,
        arrearsCents: totalArrears,
        rentReceivablesCents,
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
    rentReceivablesCents = draft.realEstate.rentReceivablesCents;
    const landlordOrganization = state.organizationState.organizations.find(
      (organization) =>
        organization.organizationId === lease.landlordId &&
        organization.kind === "faction",
    );
    const ended: GameState = {
      ...draft,
      revision: state.revision + 1,
      rng,
      realEstate: {
        ...draft.realEstate,
        arrearsCents: totalArrears,
        rentReceivablesCents,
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
          entry.propertyId !== lease.propertyId
            ? entry
            : landlordOrganization
              ? {
                  ...entry,
                  forSale: false,
                  forLease: false,
                }
              : entry.ownerId !== state.playerId
                ? { ...entry, forSale: true, forLease: true }
                : entry,
        ),
      },
    };
    const closed = closeBusinessesForLeaseEnd(
      ended,
      lease.propertyId,
      task.dueMinute,
    );
    if (!closed.ok) return closed;
    if (!landlordOrganization) {
      return {
        ok: true,
        value: {
          ...closed.value,
          realEstate: {
            ...closed.value.realEstate,
            properties: closed.value.realEstate.properties.map((entry) =>
              entry.propertyId === lease.propertyId &&
              entry.ownerId === state.playerId
                ? { ...entry, forSale: false, forLease: false }
                : entry,
            ),
          },
        },
      };
    }
    const canRelistForLease =
      landlordOrganization.status === "active" &&
      landlordOrganization.basePropertyId !== lease.propertyId &&
      !closed.value.businessState.businesses.some(
        (business) =>
          business.propertyId === lease.propertyId &&
          business.status === "active",
      ) &&
      !closed.value.territoryState.developmentProjects.some(
        (project) =>
          project.propertyId === lease.propertyId &&
          project.status === "building",
      );
    return {
      ok: true,
      value: {
        ...closed.value,
        realEstate: {
          ...closed.value.realEstate,
          properties: closed.value.realEstate.properties.map((entry) =>
            entry.propertyId === lease.propertyId
              ? { ...entry, forSale: false, forLease: canRelistForLease }
              : entry,
          ),
        },
      },
    };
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
      rng,
      realEstate: {
        ...draft.realEstate,
        arrearsCents: totalArrears,
        rentReceivablesCents,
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

export function settlePropertyRentClaimTask(
  state: GameState,
  task: PropertyRentClaimTask,
): Result<GameState> {
  const claim = state.realEstate.rentClaims.find(
    (entry) => entry.claimId === task.claimId,
  );
  if (!claim || claim.status !== "open" || claim.dueMinute !== task.dueMinute)
    return failure("INVALID_TASK", "Rent claim resolution task is stale.");
  const lease = state.realEstate.leases.find(
    (entry) => entry.leaseId === claim.leaseId,
  );
  if (!lease || lease.landlordId !== state.playerId)
    return failure("INVALID_LEASE", "Rent claim no longer belongs to you.");
  const profile = RENTAL_TENANT_PROFILES.find(
    (entry) => entry.id === lease.tenantProfileId,
  );
  const draw = nextUint32(state.rng);
  const recovered = draw.value % 10_000 < (profile?.claimRecoveryBps ?? 6_000);
  const amountCents = Math.min(claim.amountCents, lease.arrearsCents);
  let draft: GameState = { ...state, rng: draw.rng };
  if (amountCents > 0) {
    const transaction = recordLedgerTransaction(draft, {
      requestId: `property:rent-claim:${claim.claimId}`,
      minute: task.dueMinute,
      cause: recovered
        ? "property_rent_claim_recovery"
        : "property_rent_claim_writeoff",
      postings: recovered
        ? [
            { accountId: "account.player.cash", deltaCents: amountCents },
            {
              accountId: "account.asset.property_rent_receivable",
              deltaCents: -amountCents,
            },
          ]
        : [
            {
              accountId: "account.asset.property_rent_receivable",
              deltaCents: -amountCents,
            },
            {
              accountId: "account.expense.property_rent_receivable_writeoff",
              deltaCents: amountCents,
            },
          ],
    });
    if (!transaction.ok) return transaction;
    draft = transaction.value;
  }
  const claims = draft.realEstate.rentClaims.map((entry) =>
    entry.claimId === claim.claimId
      ? {
          ...entry,
          status: "resolved" as const,
          outcome: recovered
            ? ("recovered" as const)
            : ("written_off" as const),
        }
      : entry,
  );
  return {
    ok: true,
    value: {
      ...draft,
      revision: state.revision + 1,
      realEstate: {
        ...draft.realEstate,
        rentReceivablesCents:
          draft.realEstate.rentReceivablesCents - amountCents,
        rentClaims: claims,
        leases: draft.realEstate.leases.map((entry) =>
          entry.leaseId === lease.leaseId
            ? { ...entry, arrearsCents: entry.arrearsCents - amountCents }
            : entry,
        ),
      },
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
  const currentOwner = state.organizationState.organizations.find(
    (entry) => entry.organizationId === property.ownerId,
  );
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
  if (!buyerOrganizationId && currentOwner?.kind === "faction")
    return failure(
      "INVALID_PROPERTY",
      "Rival-faction property is not available for player purchase.",
    );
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
                purchaseMarketIndexBps:
                  posted.value.rivalEconomyState.districtAssetPriceBps[
                    definition.districtId
                  ] ?? 10_000,
              }
            : entry,
        ),
        leases: posted.value.realEstate.leases.map((entry) =>
          entry.propertyId === command.propertyId && entry.status === "active"
            ? { ...entry, landlordId: buyerId }
            : entry,
        ),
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
  if (state.personal.homePropertyId === command.propertyId)
    return failure("INVALID_PROPERTY", "Move out before selling your home.");
  if (property.forLease)
    return failure(
      "INVALID_PROPERTY",
      "Remove the rental listing before selling this property.",
    );
  if (
    property.ownerId === state.playerId &&
    state.realEstate.rentClaims.some(
      (claim) =>
        claim.status === "open" &&
        state.realEstate.leases.find((lease) => lease.leaseId === claim.leaseId)
          ?.propertyId === command.propertyId,
    )
  )
    return failure(
      "INVALID_PROPERTY",
      "Resolve the open rent claim before selling this property.",
    );
  const activeLease = state.realEstate.leases.find(
    (lease) =>
      lease.propertyId === command.propertyId && lease.status === "active",
  );
  if (activeLease?.tenantProfileId && activeLease.arrearsCents > 0)
    return failure(
      "INVALID_PROPERTY",
      "Resolve the tenant's unpaid rent before selling this property.",
    );
  if (
    !Number.isSafeInteger(property.bookValueCents * PROPERTY_RESALE_BPS) ||
    !property.purchaseMarketIndexBps
  )
    return failure("OVERFLOW", "Property resale value exceeds safe cents.");
  const marketValueCents = currentOwnedPropertyValueCents(state, property);
  const proceedsCents = Math.floor(
    (marketValueCents * PROPERTY_RESALE_BPS) / 10_000,
  );
  if (!Number.isSafeInteger(proceedsCents))
    return failure("OVERFLOW", "Property resale value exceeds safe cents.");
  const lossCents = property.bookValueCents - proceedsCents;
  const gainCents = proceedsCents - property.bookValueCents;
  const salePostings = [
    { accountId: "account.player.cash", deltaCents: proceedsCents },
    {
      accountId: "account.asset.properties",
      deltaCents: -property.bookValueCents,
    },
    ...(lossCents > 0
      ? [
          {
            accountId: "account.expense.property_sale_loss",
            deltaCents: lossCents,
          },
        ]
      : gainCents > 0
        ? [
            {
              accountId: "account.income.property_sale_gain",
              deltaCents: -gainCents,
            },
          ]
        : []),
    ...(activeLease?.tenantProfileId && activeLease.depositHeldCents > 0
      ? [
          {
            accountId: "account.asset.property_tenant_deposit_escrow",
            deltaCents: -activeLease.depositHeldCents,
          },
          {
            accountId: "account.liability.property_tenant_deposits",
            deltaCents: activeLease.depositHeldCents,
          },
        ]
      : []),
  ];
  const posted = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "property_sale",
    postings: salePostings,
  });
  if (!posted.ok) return posted;
  const hasActiveLease = Boolean(activeLease);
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
                forLease: !hasActiveLease,
                bookValueCents: 0,
              }
            : entry,
        ),
        leases: posted.value.realEstate.leases.map((entry) =>
          entry.propertyId === command.propertyId && entry.status === "active"
            ? {
                ...entry,
                landlordId: PROPERTY_MARKET_OWNER_ID,
                depositHeldCents:
                  entry.tenantProfileId === null ? entry.depositHeldCents : 0,
              }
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
  const availability = playerLeaseAvailability(state, command.propertyId);
  if (!availability.available)
    return failure(
      "INVALID_LEASE",
      availability.reason ?? "This property is unavailable for lease.",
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
    tenantProfileId: null,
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
  let remaining = command.amountCents;
  const paidByLeaseId = new Map<string, number>();
  const leases = [...state.realEstate.leases]
    .sort(
      (left, right) =>
        left.startedMinute - right.startedMinute ||
        compareIds(left.leaseId, right.leaseId),
    )
    .map((lease) => {
      const paid = Math.min(remaining, lease.arrearsCents);
      remaining -= paid;
      paidByLeaseId.set(lease.leaseId, paid);
      return { ...lease, arrearsCents: lease.arrearsCents - paid };
    });
  const factionCredits = new Map<string, number>();
  for (const lease of leases) {
    const paid = paidByLeaseId.get(lease.leaseId) ?? 0;
    if (paid <= 0) continue;
    const landlord = state.organizationState.organizations.find(
      (organization) =>
        organization.organizationId === lease.landlordId &&
        organization.kind === "faction",
    );
    if (landlord)
      factionCredits.set(
        landlord.treasuryAccountId,
        (factionCredits.get(landlord.treasuryAccountId) ?? 0) + paid,
      );
  }
  const postings = [
    { accountId: "account.player.cash", deltaCents: -command.amountCents },
    {
      accountId: "account.player.property_arrears",
      deltaCents: command.amountCents,
    },
    ...[...factionCredits.entries()].flatMap(([accountId, amount]) => [
      { accountId, deltaCents: amount },
      { accountId: "account.external.world", deltaCents: -amount },
    ]),
  ];
  const posted = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "property_arrears_payment",
    postings,
  });
  if (!posted.ok) return posted;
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
  if (
    lease.landlordId === state.playerId &&
    lease.tenantProfileId !== null &&
    lease.depositHeldCents > 0
  ) {
    const offsetCents = Math.min(lease.depositHeldCents, leaseArrears);
    if (offsetCents > 0) {
      const offset = recordLedgerTransaction(draft, {
        requestId: `property:owner-deposit-offset:${lease.leaseId}`,
        minute: lease.endsAtMinute,
        cause: "property_deposit_offset",
        postings: [
          {
            accountId: "account.asset.property_tenant_deposit_escrow",
            deltaCents: -offsetCents,
          },
          {
            accountId: "account.liability.property_tenant_deposits",
            deltaCents: offsetCents,
          },
          { accountId: "account.player.cash", deltaCents: offsetCents },
          {
            accountId: "account.asset.property_rent_receivable",
            deltaCents: -offsetCents,
          },
        ],
      });
      if (!offset.ok) return offset;
      draft = offset.value;
      leaseArrears -= offsetCents;
      const nextReceivable =
        draft.realEstate.rentReceivablesCents - offsetCents;
      if (nextReceivable < 0)
        return failure(
          "INVALID_AMOUNT",
          "Tenant rent receivable is inconsistent.",
        );
      draft = {
        ...draft,
        realEstate: {
          ...draft.realEstate,
          rentReceivablesCents: nextReceivable,
        },
      };
    }
    const refundCents = lease.depositHeldCents - offsetCents;
    if (refundCents > 0) {
      const refund = recordLedgerTransaction(draft, {
        requestId: `property:owner-deposit-refund:${lease.leaseId}`,
        minute: lease.endsAtMinute,
        cause: "property_deposit_refund",
        postings: [
          {
            accountId: "account.asset.property_tenant_deposit_escrow",
            deltaCents: -refundCents,
          },
          {
            accountId: "account.liability.property_tenant_deposits",
            deltaCents: refundCents,
          },
        ],
      });
      if (!refund.ok) return refund;
      draft = refund.value;
    }
    return {
      ok: true,
      value: { state: draft, leaseArrears, totalArrears },
    };
  }
  if (lease.tenantId !== state.playerId || lease.depositHeldCents === 0)
    return {
      ok: true,
      value: { state: draft, leaseArrears, totalArrears },
    };

  const offsetCents = Math.min(lease.depositHeldCents, leaseArrears);
  if (offsetCents > 0) {
    const landlord = state.organizationState.organizations.find(
      (organization) =>
        organization.organizationId === lease.landlordId &&
        organization.kind === "faction",
    );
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
        ...(landlord
          ? [
              {
                accountId: landlord.treasuryAccountId,
                deltaCents: offsetCents,
              },
              {
                accountId: "account.external.world",
                deltaCents: -offsetCents,
              },
            ]
          : []),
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
