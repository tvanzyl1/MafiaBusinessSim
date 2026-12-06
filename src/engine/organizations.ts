import { DISTRICT_DEFINITIONS, PROPERTY_DEFINITIONS } from "../content/city";
import {
  ORGANIZATION_DEFINITIONS,
  ORGANIZATION_FOUNDING_REQUIREMENTS,
  ORGANIZATION_RANKS,
  validateOrganizationContent,
} from "../content/organizations";
import { recordLedgerTransaction } from "./ledger";
import {
  appendAppliedRequestIds,
  hasAppliedRequestId,
} from "./workingCollections";
import type {
  DomainError,
  GameState,
  OrganizationCommand,
  OrganizationInstance,
  OrganizationMember,
  OrganizationPermission,
  OrganizationRank,
  OrganizationState,
  Result,
} from "./types";

export function initializeOrganizationState(): {
  organizationState: OrganizationState;
  accounts: GameState["accounts"];
} {
  const organizations: OrganizationInstance[] = [];
  const members: OrganizationMember[] = [];
  const accounts: GameState["accounts"] = {};
  for (const definition of ORGANIZATION_DEFINITIONS) {
    const bossId = `member.${definition.id}.leader`;
    organizations.push({
      organizationId: definition.organizationId,
      definitionId: definition.id,
      name: definition.name,
      kind: "faction",
      status: "active",
      createdMinute: 0,
      leaderMemberId: bossId,
      basePropertyId: definition.basePropertyId,
      treasuryAccountId: treasuryAccountId(definition.organizationId),
      propertyAssetAccountId: propertyAssetAccountId(definition.organizationId),
    });
    members.push(
      makeMember({
        memberId: bossId,
        organizationId: definition.organizationId,
        personId: definition.leaderPersonId,
        displayName: definition.leaderName,
        rank: "boss",
        joinedMinute: 0,
      }),
      makeMember({
        memberId: `member.${definition.id}.second`,
        organizationId: definition.organizationId,
        personId: definition.secondPersonId,
        displayName: definition.secondName,
        rank: "member",
        joinedMinute: 0,
      }),
    );
    const accountId = treasuryAccountId(definition.organizationId);
    accounts[accountId] = {
      id: accountId,
      currency: "USD",
      balanceCents: 0,
    };
    const arrearsAccountId = organizationArrearsAccountId(
      definition.organizationId,
    );
    accounts[arrearsAccountId] = {
      id: arrearsAccountId,
      currency: "USD",
      balanceCents: 0,
    };
    const propertyAccountId = propertyAssetAccountId(definition.organizationId);
    accounts[propertyAccountId] = {
      id: propertyAccountId,
      currency: "USD",
      balanceCents: 0,
    };
    for (const assetType of ["business_equipment", "business_inventory"]) {
      const assetAccountId =
        "account.organization." + definition.organizationId + "." + assetType;
      accounts[assetAccountId] = {
        id: assetAccountId,
        currency: "USD",
        balanceCents: 0,
      };
    }
  }
  accounts["account.external.organization_assets"] = {
    id: "account.external.organization_assets",
    currency: "USD",
    balanceCents: 0,
  };
  return {
    organizationState: {
      organizations,
      members,
      relationships: [],
      nextOrganizationNumber: 1,
      nextMemberNumber: 1,
    },
    accounts,
  };
}

/** Gives each established faction its separately booked headquarters asset. */
export function initializeFactionProperties(
  initialState: GameState,
): Result<GameState> {
  let state = initialState;
  const properties: GameState["realEstate"]["properties"] = [];
  const postings: { accountId: string; deltaCents: number }[] = [];
  let totalPropertyValueCents = 0;
  const assetOpeningRequestId = "system.organization-property-assets";
  const aggregateOpeningExists = hasAppliedRequestId(
    state.appliedRequestIds,
    assetOpeningRequestId,
  );
  const legacyOpeningsExist = ORGANIZATION_DEFINITIONS.every((definition) =>
    hasAppliedRequestId(
      state.appliedRequestIds,
      "system.organization-property." + definition.id,
    ),
  );
  const alreadyOpened = aggregateOpeningExists || legacyOpeningsExist;
  for (const definition of ORGANIZATION_DEFINITIONS) {
    const property = state.realEstate.properties.find(
      (entry) => entry.propertyId === definition.basePropertyId,
    );
    const propertyDefinition = PROPERTY_DEFINITIONS.find(
      (entry) => entry.id === definition.basePropertyId,
    );
    const organization = state.organizationState.organizations.find(
      (entry) => entry.organizationId === definition.organizationId,
    );
    if (!property || !propertyDefinition || !organization)
      return failure(
        "INVALID_PROPERTY",
        "Faction property " + definition.basePropertyId + " is unavailable.",
      );
    const alreadyOwned = property.ownerId === definition.organizationId;
    if (
      (!alreadyOwned &&
        property.ownerId !== propertyDefinition.initialOwnerId) ||
      (alreadyOwned &&
        property.bookValueCents !== propertyDefinition.purchasePriceCents)
    )
      return failure(
        "INVALID_PROPERTY",
        "Faction property " + definition.basePropertyId + " is unavailable.",
      );
    properties.push({
      propertyId: property.propertyId,
      ownerId: definition.organizationId,
      forSale: false,
      forLease: false,
      bookValueCents: propertyDefinition.purchasePriceCents,
      condition: 100,
      purchaseMarketIndexBps: 10_000,
      developedTypeId: null,
    });
    totalPropertyValueCents += propertyDefinition.purchasePriceCents;
    if (!Number.isSafeInteger(totalPropertyValueCents))
      return failure("OVERFLOW", "Faction property assets exceed safe cents.");
    if (alreadyOpened) {
      state = {
        ...state,
        accounts: {
          ...state.accounts,
          [organization.propertyAssetAccountId]: {
            ...state.accounts[organization.propertyAssetAccountId]!,
            balanceCents: propertyDefinition.purchasePriceCents,
          },
        },
      };
    } else {
      postings.push(
        {
          accountId: organization.propertyAssetAccountId,
          deltaCents: propertyDefinition.purchasePriceCents,
        },
        {
          accountId: "account.external.organization_assets",
          deltaCents: -propertyDefinition.purchasePriceCents,
        },
      );
    }
  }
  if (!alreadyOpened) {
    const posted = recordLedgerTransaction(state, {
      requestId: assetOpeningRequestId,
      minute: 0,
      cause: "opening_balance",
      postings,
    });
    if (!posted.ok) return posted;
    state = posted.value;
  } else {
    state = {
      ...state,
      accounts: {
        ...state.accounts,
        "account.external.organization_assets": {
          ...state.accounts["account.external.organization_assets"]!,
          balanceCents: aggregateOpeningExists
            ? -totalPropertyValueCents
            : state.accounts["account.external.organization_assets"]!
                .balanceCents,
        },
      },
    };
  }
  state = {
    ...state,
    revision: initialState.revision,
    realEstate: {
      ...state.realEstate,
      properties: state.realEstate.properties.map(
        (property) =>
          properties.find(
            (entry) => entry.propertyId === property.propertyId,
          ) ?? property,
      ),
    },
  };
  return { ok: true, value: state };
}

export function executeOrganizationCommand(
  state: GameState,
  command: OrganizationCommand,
): Result<GameState> {
  if (!validRequest(state, command.requestId))
    return failure(
      "DUPLICATE_REQUEST",
      "Request ID is invalid or already used.",
    );
  if (validateOrganizationContent().length)
    return failure("INVALID_OPERATION", "Organization content is invalid.");
  switch (command.type) {
    case "joinOrganization":
      return joinOrganization(state, command);
    case "leaveOrganization":
      return leaveOrganization(state, command);
    case "foundOrganization":
      return foundOrganization(state, command);
    case "recruitOrganizationMember":
      return recruitOrganizationMember(state, command);
    case "assignOrganizationMember":
      return assignOrganizationMember(state, command);
    case "promoteOrganizationMember":
      return promoteOrganizationMember(state, command);
    case "promotePlayerMembership":
      return promotePlayerMembership(state, command);
    case "transferOrganizationFunds":
      return transferOrganizationFunds(state, command);
  }
}

export function validateOrganizationState(state: GameState): boolean {
  const organizationState = state.organizationState;
  if (
    !organizationState ||
    !Array.isArray(organizationState.organizations) ||
    !Array.isArray(organizationState.members) ||
    !Array.isArray(organizationState.relationships) ||
    organizationState.organizations.length < ORGANIZATION_DEFINITIONS.length ||
    organizationState.organizations.length >
      ORGANIZATION_DEFINITIONS.length +
        ORGANIZATION_FOUNDING_REQUIREMENTS.maximumPlayerFoundedOrganizations ||
    !Number.isSafeInteger(organizationState.nextOrganizationNumber) ||
    organizationState.nextOrganizationNumber < 1 ||
    !Number.isSafeInteger(organizationState.nextMemberNumber) ||
    organizationState.nextMemberNumber < 1
  )
    return false;

  const organizationIds = new Set<string>();
  let maximumOrganizationNumber = 0;
  let activePlayerMemberships = 0;
  for (const organization of organizationState.organizations) {
    if (
      organizationIds.has(organization.organizationId) ||
      !organization.organizationId.trim() ||
      !organization.name.trim() ||
      !["faction", "player_founded"].includes(organization.kind) ||
      !["active", "dissolved"].includes(organization.status) ||
      !Number.isSafeInteger(organization.createdMinute) ||
      organization.createdMinute < 0 ||
      organization.createdMinute > state.clockMinute ||
      organization.treasuryAccountId !==
        treasuryAccountId(organization.organizationId) ||
      organization.propertyAssetAccountId !==
        propertyAssetAccountId(organization.organizationId) ||
      !state.accounts[organization.treasuryAccountId] ||
      !state.accounts[organization.propertyAssetAccountId] ||
      !state.accounts[
        organizationArrearsAccountId(organization.organizationId)
      ] ||
      state.accounts[organization.treasuryAccountId]!.balanceCents < 0 ||
      state.accounts[organization.propertyAssetAccountId]!.balanceCents < 0 ||
      state.accounts[organizationArrearsAccountId(organization.organizationId)]!
        .balanceCents > 0 ||
      (organization.definitionId !== null &&
        !ORGANIZATION_DEFINITIONS.some(
          (definition) =>
            definition.id === organization.definitionId &&
            definition.organizationId === organization.organizationId &&
            definition.name === organization.name,
        )) ||
      (organization.basePropertyId !== null &&
        !PROPERTY_DEFINITIONS.some(
          (property) => property.id === organization.basePropertyId,
        ))
    )
      return false;
    if (organization.kind === "player_founded") {
      const match = /^organization\.player-(\d+)$/.exec(
        organization.organizationId,
      );
      if (!match?.[1]) return false;
      maximumOrganizationNumber = Math.max(
        maximumOrganizationNumber,
        Number(match[1]),
      );
    }
    organizationIds.add(organization.organizationId);
    if (organization.status === "active") {
      const leader = organizationState.members.find(
        (member) => member.memberId === organization.leaderMemberId,
      );
      if (
        !leader ||
        leader.organizationId !== organization.organizationId ||
        leader.status !== "active" ||
        leader.rank !== "boss"
      )
        return false;
    }
  }

  const memberIds = new Set<string>();
  const activePeople = new Set<string>();
  let maximumMemberNumber = 0;
  for (const member of organizationState.members) {
    const organization = organizationState.organizations.find(
      (entry) => entry.organizationId === member.organizationId,
    );
    if (
      memberIds.has(member.memberId) ||
      !member.memberId.trim() ||
      !organization ||
      !member.personId.trim() ||
      !member.displayName.trim() ||
      !ORGANIZATION_RANKS.includes(member.rank) ||
      !Number.isSafeInteger(member.joinedMinute) ||
      member.joinedMinute < 0 ||
      member.joinedMinute > state.clockMinute ||
      (member.status === "active" && member.leftMinute !== null) ||
      (member.status === "left" &&
        (!Number.isSafeInteger(member.leftMinute) ||
          member.leftMinute! < member.joinedMinute ||
          member.leftMinute! > state.clockMinute)) ||
      !(member.status === "active" || member.status === "left") ||
      new Set(member.permissions).size !== member.permissions.length ||
      member.permissions.some(
        (permission) =>
          !["invite", "assign", "promote", "treasury"].includes(permission),
      ) ||
      (member.status === "active" &&
        !samePermissions(
          member.permissions,
          permissionsForRank(member.rank),
        )) ||
      (member.status === "left" && member.permissions.length > 0) ||
      (member.assignedDistrictId !== null &&
        (!DISTRICT_DEFINITIONS.some(
          (district) => district.id === member.assignedDistrictId,
        ) ||
          member.status !== "active")) ||
      (member.personId === state.playerId &&
        member.status === "active" &&
        organization.status !== "active")
    )
      return false;
    if (member.status === "active") {
      const personKey = member.personId;
      if (activePeople.has(personKey)) return false;
      activePeople.add(personKey);
      if (member.personId === state.playerId) activePlayerMemberships += 1;
    }
    const generated = /^organization-member-(\d+)$/.exec(member.memberId);
    if (generated?.[1])
      maximumMemberNumber = Math.max(maximumMemberNumber, Number(generated[1]));
    memberIds.add(member.memberId);
  }
  if (
    activePlayerMemberships > 1 ||
    organizationState.nextOrganizationNumber <= maximumOrganizationNumber ||
    organizationState.nextMemberNumber <= maximumMemberNumber
  )
    return false;
  for (const organization of organizationState.organizations) {
    if (
      organization.status === "active" &&
      !organizationState.members.some(
        (member) =>
          member.organizationId === organization.organizationId &&
          member.memberId === organization.leaderMemberId &&
          member.status === "active",
      )
    )
      return false;
  }

  const relationshipIds = new Set<string>();
  for (const relationship of organizationState.relationships) {
    const key = `${relationship.organizationId}:${relationship.personId}`;
    if (
      relationshipIds.has(key) ||
      !organizationIds.has(relationship.organizationId) ||
      !relationship.personId.trim() ||
      !Number.isSafeInteger(relationship.score) ||
      relationship.score < -100 ||
      relationship.score > 100
    )
      return false;
    relationshipIds.add(key);
  }
  for (const organization of organizationState.organizations) {
    const propertyValue = state.realEstate.properties
      .filter((property) => property.ownerId === organization.organizationId)
      .reduce((total, property) => total + property.bookValueCents, 0);
    if (
      !Number.isSafeInteger(propertyValue) ||
      propertyValue !==
        state.accounts[organization.propertyAssetAccountId]?.balanceCents
    )
      return false;
  }
  return ORGANIZATION_DEFINITIONS.every((definition) =>
    organizationState.organizations.some(
      (organization) =>
        organization.organizationId === definition.organizationId &&
        organization.definitionId === definition.id &&
        organization.kind === "faction",
    ),
  );
}

function joinOrganization(
  state: GameState,
  command: Extract<OrganizationCommand, { type: "joinOrganization" }>,
): Result<GameState> {
  if (playerMembership(state))
    return failure(
      "INVALID_OPERATION",
      "Leave your current organization first.",
    );
  const organization = state.organizationState.organizations.find(
    (entry) =>
      entry.organizationId === command.organizationId &&
      entry.status === "active",
  );
  if (!organization || organization.kind !== "faction")
    return failure("INVALID_OPERATION", "This faction cannot accept members.");
  const memberId = generatedMemberId(state.organizationState.nextMemberNumber);
  const member = makeMember({
    memberId,
    organizationId: organization.organizationId,
    personId: state.playerId,
    displayName: state.personal.playerName,
    rank: "associate",
    joinedMinute: state.clockMinute,
  });
  const relationships = setRelationship(
    state.organizationState.relationships,
    organization.organizationId,
    state.playerId,
    40,
  );
  return commitWithoutLedger(state, command.requestId, {
    ...state.organizationState,
    members: [...state.organizationState.members, member],
    relationships,
    nextMemberNumber: state.organizationState.nextMemberNumber + 1,
  });
}

function leaveOrganization(
  state: GameState,
  command: Extract<OrganizationCommand, { type: "leaveOrganization" }>,
): Result<GameState> {
  const member = playerMembership(state);
  if (!member)
    return failure("INVALID_OPERATION", "You are not formally affiliated.");
  const organization = state.organizationState.organizations.find(
    (entry) => entry.organizationId === member.organizationId,
  )!;
  const relationships = adjustRelationship(
    state.organizationState.relationships,
    member.organizationId,
    state.playerId,
    -20,
  );
  let organizations = state.organizationState.organizations;
  let members = state.organizationState.members.map((entry) =>
    entry.memberId === member.memberId
      ? {
          ...entry,
          status: "left" as const,
          leftMinute: state.clockMinute,
          permissions: [],
          assignedDistrictId: null,
        }
      : entry,
  );
  if (
    organization.kind === "player_founded" &&
    organization.leaderMemberId === member.memberId
  ) {
    organizations = organizations.map((entry) =>
      entry.organizationId === organization.organizationId
        ? { ...entry, status: "dissolved" }
        : entry,
    );
    members = members.map((entry) =>
      entry.organizationId === organization.organizationId &&
      entry.status === "active"
        ? {
            ...entry,
            status: "left",
            leftMinute: state.clockMinute,
            permissions: [],
            assignedDistrictId: null,
          }
        : entry,
    );
  }
  return commitWithoutLedger(state, command.requestId, {
    ...state.organizationState,
    organizations,
    members,
    relationships,
  });
}

function foundOrganization(
  state: GameState,
  command: Extract<OrganizationCommand, { type: "foundOrganization" }>,
): Result<GameState> {
  const name = command.name.trim();
  const policy = ORGANIZATION_FOUNDING_REQUIREMENTS;
  if (playerMembership(state))
    return failure(
      "INVALID_OPERATION",
      "Leave your current organization before founding one.",
    );
  if (
    name.length < 3 ||
    name.length > 60 ||
    /[<>]/.test(name) ||
    Array.from(name).some((character) => character.charCodeAt(0) < 32) ||
    state.organizationState.organizations.some(
      (organization) =>
        organization.name.toLocaleLowerCase("en-US") ===
        name.toLocaleLowerCase("en-US"),
    )
  )
    return failure(
      "INVALID_OPERATION",
      "Organization name is invalid or already used.",
    );
  if (state.personal.streetReputation < policy.minimumStreetReputation)
    return failure(
      "INVALID_OPERATION",
      "More street reputation is needed to found an organization.",
    );
  if (
    (state.accounts["account.player.cash"]?.balanceCents ?? -1) <
    policy.minimumAvailableCashCents
  )
    return failure(
      "INSUFFICIENT_FUNDS",
      "The founding cash threshold is not met.",
    );
  const hasBase =
    state.realEstate.properties.some(
      (property) =>
        property.propertyId === command.basePropertyId &&
        property.ownerId === state.playerId,
    ) ||
    state.realEstate.leases.some(
      (lease) =>
        lease.propertyId === command.basePropertyId &&
        lease.tenantId === state.playerId &&
        lease.status === "active",
    );
  if (!hasBase)
    return failure(
      "INVALID_PROPERTY",
      "Choose a property you own or actively lease as the organization base.",
    );
  const contact = state.personal.contacts.find(
    (entry) => entry.id === command.recruitContactId,
  );
  if (!contact || hasActiveAffiliation(state, contact.id))
    return failure(
      "INVALID_OPERATION",
      "Founding requires one known, unaffiliated recruit.",
    );
  if (
    state.organizationState.organizations.filter(
      (entry) => entry.kind === "player_founded",
    ).length >= policy.maximumPlayerFoundedOrganizations
  )
    return failure(
      "INVALID_OPERATION",
      "The player-founded organization limit is reached.",
    );

  const number = state.organizationState.nextOrganizationNumber;
  const organizationId = `organization.player-${pad(number)}`;
  const leaderMemberId = generatedMemberId(
    state.organizationState.nextMemberNumber,
  );
  const recruitMemberId = generatedMemberId(
    state.organizationState.nextMemberNumber + 1,
  );
  const accountId = treasuryAccountId(organizationId);
  const propertyAccountId = propertyAssetAccountId(organizationId);
  const organization: OrganizationInstance = {
    organizationId,
    definitionId: null,
    name,
    kind: "player_founded",
    status: "active",
    createdMinute: state.clockMinute,
    leaderMemberId,
    basePropertyId: command.basePropertyId,
    treasuryAccountId: accountId,
    propertyAssetAccountId: propertyAccountId,
  };
  const founder = makeMember({
    memberId: leaderMemberId,
    organizationId,
    personId: state.playerId,
    displayName: state.personal.playerName,
    rank: "boss",
    joinedMinute: state.clockMinute,
  });
  const recruit = makeMember({
    memberId: recruitMemberId,
    organizationId,
    personId: contact.id,
    displayName: contact.name,
    rank: "associate",
    joinedMinute: state.clockMinute,
  });
  const relationships = setRelationship(
    setRelationship(
      state.organizationState.relationships,
      organizationId,
      state.playerId,
      70,
    ),
    organizationId,
    contact.id,
    50,
  );
  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      accounts: {
        ...state.accounts,
        [accountId]: { id: accountId, currency: "USD", balanceCents: 0 },
        [propertyAccountId]: {
          id: propertyAccountId,
          currency: "USD",
          balanceCents: 0,
        },
        [organizationArrearsAccountId(organizationId)]: {
          id: organizationArrearsAccountId(organizationId),
          currency: "USD",
          balanceCents: 0,
        },
        ["account.organization." + organizationId + ".business_equipment"]: {
          id: "account.organization." + organizationId + ".business_equipment",
          currency: "USD",
          balanceCents: 0,
        },
        ["account.organization." + organizationId + ".business_inventory"]: {
          id: "account.organization." + organizationId + ".business_inventory",
          currency: "USD",
          balanceCents: 0,
        },
      },
      appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
        command.requestId,
      ]),
      organizationState: {
        ...state.organizationState,
        organizations: [...state.organizationState.organizations, organization],
        members: [...state.organizationState.members, founder, recruit],
        relationships,
        nextOrganizationNumber: number + 1,
        nextMemberNumber: state.organizationState.nextMemberNumber + 2,
      },
    },
  };
}

function recruitOrganizationMember(
  state: GameState,
  command: Extract<OrganizationCommand, { type: "recruitOrganizationMember" }>,
): Result<GameState> {
  const organization = activeOrganization(state, command.organizationId);
  const actor = playerMembership(state);
  if (
    !organization ||
    !actor ||
    actor.organizationId !== organization.organizationId ||
    !actor.permissions.includes("invite")
  )
    return failure(
      "INVALID_OPERATION",
      "Your rank does not allow recruitment for this organization.",
    );
  const contact = state.personal.contacts.find(
    (entry) => entry.id === command.contactId,
  );
  if (!contact || hasActiveAffiliation(state, contact.id))
    return failure(
      "INVALID_OPERATION",
      "Choose a known, unaffiliated contact.",
    );
  const memberId = generatedMemberId(state.organizationState.nextMemberNumber);
  const member = makeMember({
    memberId,
    organizationId: organization.organizationId,
    personId: contact.id,
    displayName: contact.name,
    rank: "associate",
    joinedMinute: state.clockMinute,
  });
  const relationships = setRelationship(
    state.organizationState.relationships,
    organization.organizationId,
    contact.id,
    50,
  );
  return commitWithoutLedger(state, command.requestId, {
    ...state.organizationState,
    members: [...state.organizationState.members, member],
    relationships,
    nextMemberNumber: state.organizationState.nextMemberNumber + 1,
  });
}

function assignOrganizationMember(
  state: GameState,
  command: Extract<OrganizationCommand, { type: "assignOrganizationMember" }>,
): Result<GameState> {
  const actor = playerMembership(state);
  const target = state.organizationState.members.find(
    (entry) =>
      entry.memberId === command.memberId &&
      entry.organizationId === command.organizationId &&
      entry.status === "active",
  );
  if (
    !actor ||
    actor.organizationId !== command.organizationId ||
    !actor.permissions.includes("assign") ||
    !target
  )
    return failure("INVALID_OPERATION", "Your rank cannot assign this member.");
  if (
    command.districtId !== null &&
    !DISTRICT_DEFINITIONS.some((district) => district.id === command.districtId)
  )
    return failure("INVALID_OPERATION", "Assignment district is invalid.");
  return commitWithoutLedger(state, command.requestId, {
    ...state.organizationState,
    members: state.organizationState.members.map((entry) =>
      entry.memberId === target.memberId
        ? { ...entry, assignedDistrictId: command.districtId }
        : entry,
    ),
  });
}

function promoteOrganizationMember(
  state: GameState,
  command: Extract<OrganizationCommand, { type: "promoteOrganizationMember" }>,
): Result<GameState> {
  const actor = playerMembership(state);
  const target = state.organizationState.members.find(
    (entry) =>
      entry.memberId === command.memberId &&
      entry.organizationId === command.organizationId &&
      entry.status === "active",
  );
  if (
    !actor ||
    actor.organizationId !== command.organizationId ||
    !actor.permissions.includes("promote") ||
    !target
  )
    return failure(
      "INVALID_OPERATION",
      "Your rank cannot promote this member.",
    );
  const rankIndex = ORGANIZATION_RANKS.indexOf(target.rank);
  if (rankIndex < 0 || rankIndex >= ORGANIZATION_RANKS.length - 2)
    return failure(
      "INVALID_OPERATION",
      "Leadership succession is outside this milestone.",
    );
  const nextRank = ORGANIZATION_RANKS[rankIndex + 1]!;
  return commitWithoutLedger(state, command.requestId, {
    ...state.organizationState,
    members: state.organizationState.members.map((entry) =>
      entry.memberId === target.memberId
        ? {
            ...entry,
            rank: nextRank,
            permissions: permissionsForRank(nextRank),
          }
        : entry,
    ),
  });
}

function promotePlayerMembership(
  state: GameState,
  command: Extract<OrganizationCommand, { type: "promotePlayerMembership" }>,
): Result<GameState> {
  const member = playerMembership(state);
  if (!member || member.organizationId !== command.organizationId)
    return failure(
      "INVALID_OPERATION",
      "No player membership was found in this organization.",
    );
  const rankIndex = ORGANIZATION_RANKS.indexOf(member.rank);
  if (rankIndex < 0 || rankIndex >= ORGANIZATION_RANKS.length - 2)
    return failure(
      "INVALID_OPERATION",
      "Leadership succession is outside this milestone.",
    );
  const nextRank = ORGANIZATION_RANKS[rankIndex + 1]!;
  const standing =
    state.organizationState.relationships.find(
      (entry) =>
        entry.organizationId === member.organizationId &&
        entry.personId === state.playerId,
    )?.score ?? 0;
  if (standing < 40 + (rankIndex + 1) * 10)
    return failure(
      "INVALID_OPERATION",
      "Improve standing with the organization before requesting promotion.",
    );
  return commitWithoutLedger(state, command.requestId, {
    ...state.organizationState,
    members: state.organizationState.members.map((entry) =>
      entry.memberId === member.memberId
        ? {
            ...entry,
            rank: nextRank,
            permissions: permissionsForRank(nextRank),
          }
        : entry,
    ),
  });
}

function transferOrganizationFunds(
  state: GameState,
  command: Extract<OrganizationCommand, { type: "transferOrganizationFunds" }>,
): Result<GameState> {
  const organization = activeOrganization(state, command.organizationId);
  const member = playerMembership(state);
  if (
    !organization ||
    !member ||
    member.organizationId !== organization.organizationId
  )
    return failure(
      "INVALID_OPERATION",
      "Active membership is required for organization transfers.",
    );
  if (!Number.isSafeInteger(command.amountCents) || command.amountCents <= 0)
    return failure(
      "INVALID_AMOUNT",
      "Transfer amount must be positive safe integer cents.",
    );
  if (
    command.direction === "to_player" &&
    !member.permissions.includes("treasury")
  )
    return failure(
      "INVALID_OPERATION",
      "Your rank does not have treasury withdrawal permission.",
    );
  const player = state.accounts["account.player.cash"];
  const treasury = state.accounts[organization.treasuryAccountId];
  if (!player || !treasury)
    return failure(
      "INVALID_ACCOUNT",
      "Organization or personal account is missing.",
    );
  const from = command.direction === "to_organization" ? player : treasury;
  const to = command.direction === "to_organization" ? treasury : player;
  if (from.balanceCents < command.amountCents)
    return failure(
      "INSUFFICIENT_FUNDS",
      "Transfer exceeds the source account balance.",
    );
  const posted = recordLedgerTransaction(state, {
    requestId: command.requestId,
    minute: state.clockMinute,
    cause: "organization_transfer",
    postings: [
      { accountId: from.id, deltaCents: -command.amountCents },
      { accountId: to.id, deltaCents: command.amountCents },
    ],
  });
  if (!posted.ok) return posted;
  const change =
    command.direction === "to_organization"
      ? Math.min(10, Math.floor(command.amountCents / 10_000))
      : 0;
  return {
    ok: true,
    value: {
      ...posted.value,
      organizationState: {
        ...posted.value.organizationState,
        relationships: change
          ? adjustRelationship(
              posted.value.organizationState.relationships,
              organization.organizationId,
              state.playerId,
              change,
            )
          : posted.value.organizationState.relationships,
      },
    },
  };
}

function commitWithoutLedger(
  state: GameState,
  requestId: string,
  organizationState: OrganizationState,
): Result<GameState> {
  return {
    ok: true,
    value: {
      ...state,
      revision: state.revision + 1,
      appliedRequestIds: appendAppliedRequestIds(state.appliedRequestIds, [
        requestId,
      ]),
      organizationState,
    },
  };
}

function makeMember(input: {
  memberId: string;
  organizationId: string;
  personId: string;
  displayName: string;
  rank: OrganizationRank;
  joinedMinute: number;
}): OrganizationMember {
  return {
    ...input,
    status: "active",
    leftMinute: null,
    permissions: permissionsForRank(input.rank),
    assignedDistrictId: null,
  };
}

function permissionsForRank(rank: OrganizationRank): OrganizationPermission[] {
  switch (rank) {
    case "associate":
    case "member":
    case "soldier":
      return [];
    case "captain":
      return ["assign"];
    case "lieutenant":
      return ["assign", "invite"];
    case "underboss":
      return ["assign", "invite", "promote"];
    case "boss":
      return ["assign", "invite", "promote", "treasury"];
  }
}

function playerMembership(state: GameState): OrganizationMember | undefined {
  return state.organizationState.members.find(
    (member) =>
      member.personId === state.playerId && member.status === "active",
  );
}

function hasActiveAffiliation(state: GameState, personId: string): boolean {
  return state.organizationState.members.some(
    (member) => member.personId === personId && member.status === "active",
  );
}

function activeOrganization(
  state: GameState,
  organizationId: string,
): OrganizationInstance | undefined {
  return state.organizationState.organizations.find(
    (organization) =>
      organization.organizationId === organizationId &&
      organization.status === "active",
  );
}

function setRelationship(
  relationships: OrganizationState["relationships"],
  organizationId: string,
  personId: string,
  score: number,
): OrganizationState["relationships"] {
  const existing = relationships.find(
    (entry) =>
      entry.organizationId === organizationId && entry.personId === personId,
  );
  return existing
    ? relationships.map((entry) =>
        entry === existing ? { ...entry, score: clampStanding(score) } : entry,
      )
    : [
        ...relationships,
        { organizationId, personId, score: clampStanding(score) },
      ];
}

function adjustRelationship(
  relationships: OrganizationState["relationships"],
  organizationId: string,
  personId: string,
  amount: number,
): OrganizationState["relationships"] {
  const score =
    relationships.find(
      (entry) =>
        entry.organizationId === organizationId && entry.personId === personId,
    )?.score ?? 0;
  return setRelationship(
    relationships,
    organizationId,
    personId,
    score + amount,
  );
}

function samePermissions(
  left: readonly OrganizationPermission[],
  right: readonly OrganizationPermission[],
): boolean {
  return (
    left.length === right.length && right.every((item) => left.includes(item))
  );
}

function treasuryAccountId(organizationId: string): string {
  return `account.organization.${organizationId}.treasury`;
}

function propertyAssetAccountId(organizationId: string): string {
  return `account.organization.${organizationId}.property_assets`;
}

function organizationArrearsAccountId(organizationId: string): string {
  return `account.organization.${organizationId}.business_arrears`;
}

function generatedMemberId(number: number): string {
  return `organization-member-${pad(number)}`;
}

function pad(number: number): string {
  return number.toString().padStart(6, "0");
}

function clampStanding(score: number): number {
  return Math.max(-100, Math.min(100, score));
}

function validRequest(state: GameState, id: string): boolean {
  return (
    !!id.trim() &&
    id.length <= 120 &&
    !hasAppliedRequestId(state.appliedRequestIds, id)
  );
}

function failure<T = never>(
  code: DomainError["code"],
  message: string,
): Result<T> {
  return { ok: false, error: { code, message } };
}
