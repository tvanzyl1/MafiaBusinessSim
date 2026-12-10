import type { DomainError, GameState, Result } from "./types";
import {
  CONTACT_DEFINITIONS,
  HOUSING_DEFINITIONS,
  JOB_DEFINITIONS,
  VEHICLE_DEFINITIONS,
} from "../content/personal";
import {
  PROPERTY_DEFINITIONS,
  PROPERTY_MARKET_OWNER_ID,
  validateCityContent,
} from "../content/city";
import { validateBusinessState } from "./businesses";
import { validateWorkforceState } from "./workforce";
import { validateEventSystem } from "./events";
import { validateOrganizationState } from "./organizations";
import { ORGANIZATION_DEFINITIONS } from "../content/organizations";
import { validateRivalEconomyState } from "./rivals";
import { validateTerritoryState } from "./territory";
import { isDevelopmentProperty } from "./territory";
import { validateManagementState } from "./management";
import { validateCampaignState } from "./campaign";
import { validateLoanState } from "./loans";
import { hasAppliedRequestId } from "./workingCollections";
import type { JournalTransaction } from "./types";
import { RENTAL_TENANT_PROFILES } from "../content/propertyPortfolio";

export function validateState(state: GameState): Result<true> {
  if (
    state.stateVersion !== 15 ||
    !Number.isSafeInteger(state.revision) ||
    state.revision < 0 ||
    !Number.isSafeInteger(state.clockMinute) ||
    state.clockMinute < 0
  ) {
    return invalid(
      "INVALID_TIME",
      "State version, revision, or game minute is invalid.",
    );
  }
  if (
    state.rng.algorithm !== "xorshift32" ||
    state.rng.version !== 1 ||
    !Number.isSafeInteger(state.rng.state) ||
    state.rng.state <= 0 ||
    state.rng.state > 0xffff_ffff
  ) {
    return invalid(
      "INVALID_SEED",
      "Persisted RNG algorithm, version, or state is invalid.",
    );
  }
  if (
    !state.playerId ||
    !Number.isSafeInteger(state.nextId) ||
    state.nextId < 1 ||
    !state.accounts["account.player.cash"]
  ) {
    return invalid(
      "INVALID_ACCOUNT",
      "Player identity, next ID counter, or player account is invalid.",
    );
  }
  if (!validatePersonalState(state))
    return invalid(
      "INVALID_TASK",
      "Personal profile, offers, operations or expenses are invalid.",
    );
  if (!validateRealEstateState(state))
    return invalid(
      "INVALID_PROPERTY",
      "Property ownership, occupancy, leases or rent balances are invalid.",
    );
  if (!validateBusinessState(state))
    return invalid(
      "INVALID_BUSINESS",
      "Business records, inventory or accounting are invalid.",
    );
  if (!validateWorkforceState(state))
    return invalid(
      "INVALID_EMPLOYEE",
      "Workforce, operations or payroll are invalid.",
    );
  if (!validateEventSystem(state))
    return invalid(
      "INVALID_OPERATION",
      "Event, heat or investigation state is invalid.",
    );

  if (!validateJournalArchive(state))
    return invalid(
      "INVALID_AMOUNT",
      "Archived journal summaries do not reconcile.",
    );
  const balances = new Map<string, number>();
  for (const [accountId, account] of Object.entries(state.accounts)) {
    if (
      account.id !== accountId ||
      account.currency !== "USD" ||
      !Number.isSafeInteger(account.balanceCents)
    )
      return invalid("INVALID_AMOUNT", `Account ${accountId} is invalid.`);
    balances.set(
      accountId,
      state.journalArchive.openingBalances[accountId] ?? 0,
    );
  }
  if (!validateOrganizationState(state))
    return invalid(
      "INVALID_OPERATION",
      "Organization membership, permissions or account state is invalid.",
    );
  if (!validateRivalEconomyState(state))
    return invalid(
      "INVALID_OPERATION",
      "Rival plans, market indexes or scheduled decisions are invalid.",
    );
  if (!validateTerritoryState(state))
    return invalid(
      "INVALID_OPERATION",
      "Territory, faction relationships, development or district influence is invalid.",
    );
  if (!validateManagementState(state))
    return invalid(
      "INVALID_OPERATION",
      "Management policy, budget or exception state is invalid.",
    );
  if (!validateCampaignState(state))
    return invalid(
      "INVALID_OPERATION",
      "Campaign completions, achievements or review state is invalid.",
    );

  const transactionIds = new Set<string>();
  for (const transaction of state.journalArchive.pinnedTransactions) {
    if (!validateArchivedTransaction(state, transaction, transactionIds))
      return invalid(
        "INVALID_AMOUNT",
        "Pinned archive transaction is invalid.",
      );
  }
  for (const transaction of state.journal) {
    if (
      transactionIds.has(transaction.id) ||
      !Number.isSafeInteger(transaction.minute) ||
      transaction.minute < 0 ||
      !transaction.requestId ||
      transaction.postings.length < 2
    ) {
      return invalid(
        "DUPLICATE_REQUEST",
        `Journal transaction ${transaction.id} has invalid identity or time.`,
      );
    }
    transactionIds.add(transaction.id);
    let total = 0;
    for (const posting of transaction.postings) {
      const balance = balances.get(posting.accountId);
      if (balance === undefined || !Number.isSafeInteger(posting.deltaCents))
        return invalid(
          "INVALID_ACCOUNT",
          `Posting in ${transaction.id} references an invalid account or amount.`,
        );
      total += posting.deltaCents;
      const next = balance + posting.deltaCents;
      if (!Number.isSafeInteger(total) || !Number.isSafeInteger(next))
        return invalid(
          "OVERFLOW",
          `Journal transaction ${transaction.id} exceeds safe cents.`,
        );
      balances.set(posting.accountId, next);
    }
    if (total !== 0)
      return invalid(
        "INVALID_AMOUNT",
        `Journal transaction ${transaction.id} does not balance.`,
      );
  }
  if (!validateLoanState(state))
    return invalid(
      "INVALID_OPERATION",
      "Loan balances, payment schedule or arrears do not reconcile.",
    );

  for (const [accountId, account] of Object.entries(state.accounts)) {
    if (balances.get(accountId) !== account.balanceCents)
      return invalid(
        "INVALID_AMOUNT",
        `Account ${accountId} does not reconcile to the journal.`,
      );
  }
  if (
    new Set(state.appliedRequestIds).size !== state.appliedRequestIds.length ||
    state.appliedRequestIds.some(
      (requestId) => !requestId.trim() || requestId.length > 120,
    )
  )
    return invalid("DUPLICATE_REQUEST", "Applied request IDs must be unique.");
  const taskIds = new Set<string>();
  for (const task of state.scheduledTasks) {
    if (
      taskIds.has(task.id) ||
      !Number.isSafeInteger(task.dueMinute) ||
      task.dueMinute <= state.clockMinute ||
      !Number.isSafeInteger(task.phase) ||
      task.phase < 0
    ) {
      return invalid("INVALID_TASK", `Scheduled task ${task.id} is invalid.`);
    }
    if (
      (task.kind === "credit" &&
        (!Number.isSafeInteger(task.amountCents) ||
          task.amountCents <= 0 ||
          !state.accounts[task.accountId])) ||
      (task.kind === "operation_completion" &&
        !state.personal.operations.some(
          (operation) =>
            operation.operationId === task.operationId &&
            operation.status === "active" &&
            operation.dueMinute === task.dueMinute,
        )) ||
      (task.kind === "daily_expense" &&
        task.expense !== "rent" &&
        task.expense !== "living") ||
      (task.kind === "offer_refresh" &&
        task.dueMinute !== state.personal.nextOfferRefreshMinute) ||
      (task.kind === "property_rent" &&
        !state.realEstate.leases.some(
          (lease) =>
            lease.leaseId === task.leaseId &&
            lease.status === "active" &&
            lease.nextRentMinute === task.dueMinute,
        )) ||
      (task.kind === "property_rent_claim_resolution" &&
        !state.realEstate.rentClaims.some(
          (claim) =>
            claim.claimId === task.claimId &&
            claim.status === "open" &&
            claim.dueMinute === task.dueMinute,
        )) ||
      (task.kind === "business_hour" &&
        !state.businessState.businesses.some(
          (business) =>
            business.businessId === task.businessId &&
            business.status === "active" &&
            business.nextTradeMinute === task.dueMinute,
        )) ||
      (task.kind === "employee_payroll" &&
        !state.workforceState.employees.some(
          (employee) =>
            employee.employeeId === task.employeeId &&
            employee.status === "active" &&
            employee.assignedBusinessId !== null &&
            employee.nextPayrollMinute === task.dueMinute,
        )) ||
      (task.kind === "supply_run_completion" &&
        !state.workforceState.operations.some(
          (operation) =>
            operation.operationId === task.operationId &&
            operation.status === "active" &&
            operation.dueMinute === task.dueMinute,
        )) ||
      (task.kind === "rival_decision" &&
        task.dueMinute !== state.rivalEconomyState.nextDecisionMinute) ||
      (task.kind === "territory_update" &&
        task.dueMinute !== state.territoryState.nextUpdateMinute) ||
      (task.kind === "development_completion" &&
        !state.territoryState.developmentProjects.some(
          (project) =>
            project.propertyId === task.propertyId &&
            project.status === "building" &&
            project.dueMinute === task.dueMinute,
        )) ||
      (task.kind === "management_review" &&
        task.dueMinute !== state.managementState.nextReviewMinute) ||
      (task.kind === "campaign_review" &&
        task.dueMinute !== state.campaignState.nextReviewMinute)
    )
      return invalid("INVALID_TASK", `Scheduled task ${task.id} is invalid.`);
    taskIds.add(task.id);
  }
  if (
    state.personal.operations.some(
      (operation) =>
        operation.status === "active" &&
        !state.scheduledTasks.some(
          (task) =>
            task.kind === "operation_completion" &&
            task.operationId === operation.operationId,
        ),
    )
  )
    return invalid(
      "INVALID_TASK",
      "Active personal operation has no completion task.",
    );
  return { ok: true, value: true };
}

function validateJournalArchive(state: GameState): boolean {
  const archive = state.journalArchive;
  if (
    !archive ||
    !Number.isSafeInteger(archive.archivedTransactionCount) ||
    archive.archivedTransactionCount < 0 ||
    !Number.isSafeInteger(archive.throughMinute) ||
    archive.throughMinute < 0 ||
    !Array.isArray(archive.months) ||
    !Array.isArray(archive.pinnedTransactions) ||
    !archive.openingBalances ||
    typeof archive.openingBalances !== "object"
  )
    return false;
  const accountTotals: Record<string, number> = {};
  let transactionCount = 0;
  let previousMonth = -1;
  for (const month of archive.months) {
    if (
      !Number.isSafeInteger(month.monthIndex) ||
      month.monthIndex <= previousMonth ||
      !Number.isSafeInteger(month.transactionCount) ||
      month.transactionCount <= 0 ||
      !month.transactionCountsByCause ||
      !month.postingTotals ||
      !month.postingTotalsByCause
    )
      return false;
    previousMonth = month.monthIndex;
    transactionCount += month.transactionCount;
    if (!Number.isSafeInteger(transactionCount)) return false;
    if (!validBalancedTotals(month.postingTotals)) return false;
    for (const [accountId, amount] of Object.entries(month.postingTotals)) {
      if (!addToTotals(accountTotals, accountId, amount)) return false;
    }
    let causeCount = 0;
    const causeTotals: Record<string, number> = {};
    for (const [cause, count] of Object.entries(
      month.transactionCountsByCause,
    )) {
      if (!cause || !Number.isSafeInteger(count) || count <= 0) return false;
      causeCount += count;
      if (!Number.isSafeInteger(causeCount)) return false;
      const postings =
        month.postingTotalsByCause[cause as JournalTransaction["cause"]];
      if (!postings || !validBalancedTotals(postings)) return false;
      for (const [accountId, amount] of Object.entries(postings)) {
        if (!addToTotals(causeTotals, accountId, amount)) return false;
      }
    }
    if (
      causeCount !== month.transactionCount ||
      Object.keys(month.postingTotalsByCause).some(
        (cause) => !(cause in month.transactionCountsByCause),
      ) ||
      !sameTotals(causeTotals, month.postingTotals)
    )
      return false;
  }
  if (transactionCount !== archive.archivedTransactionCount) return false;
  for (const [accountId, amount] of Object.entries(archive.openingBalances)) {
    if (!accountId || !Number.isSafeInteger(amount)) return false;
  }
  if (!sameTotals(accountTotals, archive.openingBalances)) return false;
  const openingTotal = Object.values(archive.openingBalances).reduce(
    (sum, amount) => sum + amount,
    0,
  );
  if (!Number.isSafeInteger(openingTotal) || openingTotal !== 0) return false;
  if (archive.archivedTransactionCount === 0)
    return (
      archive.throughMinute === 0 &&
      archive.months.length === 0 &&
      archive.pinnedTransactions.length === 0 &&
      Object.keys(archive.openingBalances).length === 0
    );
  return archive.throughMinute < state.clockMinute;
}

function validateArchivedTransaction(
  state: GameState,
  transaction: JournalTransaction,
  transactionIds: Set<string>,
): boolean {
  if (
    transactionIds.has(transaction.id) ||
    !transaction.id.trim() ||
    !Number.isSafeInteger(transaction.minute) ||
    transaction.minute < 0 ||
    transaction.minute > state.journalArchive.throughMinute ||
    !transaction.requestId ||
    !Array.isArray(transaction.postings) ||
    transaction.postings.length < 2
  )
    return false;
  transactionIds.add(transaction.id);
  let total = 0;
  for (const posting of transaction.postings) {
    if (
      !state.accounts[posting.accountId] ||
      !Number.isSafeInteger(posting.deltaCents)
    )
      return false;
    total += posting.deltaCents;
    if (!Number.isSafeInteger(total)) return false;
  }
  return total === 0;
}

function validBalancedTotals(totals: Record<string, number>): boolean {
  if (!totals || typeof totals !== "object") return false;
  let sum = 0;
  for (const [accountId, amount] of Object.entries(totals)) {
    if (!accountId || !Number.isSafeInteger(amount)) return false;
    sum += amount;
    if (!Number.isSafeInteger(sum)) return false;
  }
  return sum === 0;
}

function addToTotals(
  totals: Record<string, number>,
  accountId: string,
  amount: number,
): boolean {
  const next = (totals[accountId] ?? 0) + amount;
  if (!Number.isSafeInteger(next)) return false;
  totals[accountId] = next;
  return true;
}

function sameTotals(
  left: Record<string, number>,
  right: Record<string, number>,
): boolean {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((key) => (left[key] ?? 0) === (right[key] ?? 0));
}

function validateRealEstateState(state: GameState): boolean {
  const realEstate = state.realEstate;
  if (
    !realEstate ||
    validateCityContent().length > 0 ||
    realEstate.properties.length !== PROPERTY_DEFINITIONS.length ||
    !Number.isSafeInteger(realEstate.arrearsCents) ||
    realEstate.arrearsCents < 0 ||
    !Number.isSafeInteger(realEstate.rentReceivablesCents) ||
    realEstate.rentReceivablesCents < 0 ||
    !Array.isArray(realEstate.rentClaims)
  )
    return false;

  const expectedOwnerIds = new Set([
    PROPERTY_MARKET_OWNER_ID,
    ...PROPERTY_DEFINITIONS.map((definition) => definition.initialOwnerId),
    ...ORGANIZATION_DEFINITIONS.map((definition) => definition.organizationId),
  ]);
  const organizationOwnerIds = new Set(
    ORGANIZATION_DEFINITIONS.map((definition) => definition.organizationId),
  );
  const properties = new Map<string, (typeof realEstate.properties)[number]>();
  let ownedBookValueCents = 0;
  const organizationBookValues = new Map<string, number>();
  for (const property of realEstate.properties) {
    const definition = PROPERTY_DEFINITIONS.find(
      (entry) => entry.id === property.propertyId,
    );
    if (
      !definition ||
      properties.has(property.propertyId) ||
      typeof property.ownerId !== "string" ||
      !property.ownerId.trim() ||
      (property.ownerId !== state.playerId &&
        !expectedOwnerIds.has(property.ownerId)) ||
      typeof property.forSale !== "boolean" ||
      typeof property.forLease !== "boolean" ||
      !Number.isSafeInteger(property.bookValueCents) ||
      property.bookValueCents < 0 ||
      !Number.isSafeInteger(property.condition) ||
      property.condition < 0 ||
      property.condition > 100 ||
      !Number.isSafeInteger(property.purchaseMarketIndexBps) ||
      property.purchaseMarketIndexBps < 8_000 ||
      property.purchaseMarketIndexBps > 15_000 ||
      (property.developedTypeId !== null &&
        (!isDevelopmentProperty(property.propertyId) ||
          property.developedTypeId !== "property-type.commercial")) ||
      (!isDevelopmentProperty(property.propertyId) &&
        property.developedTypeId !== null) ||
      (property.ownerId === state.playerId && property.bookValueCents <= 0) ||
      (property.ownerId !== state.playerId &&
        !organizationOwnerIds.has(property.ownerId) &&
        property.bookValueCents !== 0) ||
      (organizationOwnerIds.has(property.ownerId) &&
        property.bookValueCents <= 0) ||
      (property.ownerId === state.playerId && property.forSale) ||
      (property.ownerId === state.playerId &&
        property.forLease &&
        state.personal.homePropertyId === property.propertyId)
    )
      return false;
    properties.set(property.propertyId, property);
    if (organizationOwnerIds.has(property.ownerId)) {
      const value =
        (organizationBookValues.get(property.ownerId) ?? 0) +
        property.bookValueCents;
      if (!Number.isSafeInteger(value)) return false;
      organizationBookValues.set(property.ownerId, value);
    }
    if (property.ownerId === state.playerId) {
      ownedBookValueCents += property.bookValueCents;
      if (!Number.isSafeInteger(ownedBookValueCents)) return false;
    }
  }

  const leaseIds = new Set<string>();
  const activePropertyIds = new Set<string>();
  let totalArrearsCents = 0;
  let heldDepositCents = 0;
  let tenantDepositEscrowCents = 0;
  let rentReceivableCents = 0;
  for (const lease of realEstate.leases) {
    const definition = PROPERTY_DEFINITIONS.find(
      (entry) => entry.id === lease.propertyId,
    );
    const property = properties.get(lease.propertyId);
    const tenantDefinition = PROPERTY_DEFINITIONS.find(
      (entry) => entry.initialTenant?.tenantId === lease.tenantId,
    )?.initialTenant;
    const tenantIsKnown =
      lease.tenantId === state.playerId &&
      lease.tenantName === state.personal.playerName
        ? true
        : tenantDefinition?.tenantName === lease.tenantName;
    if (
      leaseIds.has(lease.leaseId) ||
      !lease.leaseId.trim() ||
      !definition ||
      !property ||
      (lease.status === "active" && lease.landlordId !== property.ownerId) ||
      !lease.tenantId.trim() ||
      lease.tenantId === lease.landlordId ||
      !lease.tenantName.trim() ||
      (!tenantIsKnown &&
        !RENTAL_TENANT_PROFILES.some(
          (profile) =>
            profile.id === lease.tenantProfileId &&
            profile.id === lease.tenantId &&
            profile.name === lease.tenantName,
        )) ||
      (lease.tenantProfileId !== null &&
        !RENTAL_TENANT_PROFILES.some(
          (profile) => profile.id === lease.tenantProfileId,
        )) ||
      !Number.isSafeInteger(lease.dailyRentCents) ||
      lease.dailyRentCents <= 0 ||
      !Number.isSafeInteger(lease.startedMinute) ||
      !Number.isSafeInteger(lease.endsAtMinute) ||
      lease.startedMinute < 0 ||
      lease.endsAtMinute <= lease.startedMinute ||
      !Number.isSafeInteger(lease.nextRentMinute) ||
      !Number.isSafeInteger(lease.depositHeldCents) ||
      lease.depositHeldCents < 0 ||
      !Number.isSafeInteger(lease.arrearsCents) ||
      lease.arrearsCents < 0 ||
      (lease.status !== "active" && lease.status !== "ended")
    )
      return false;
    if (lease.status === "active") {
      if (
        activePropertyIds.has(lease.propertyId) ||
        lease.nextRentMinute <= state.clockMinute ||
        lease.nextRentMinute > lease.endsAtMinute ||
        property.forLease
      )
        return false;
      activePropertyIds.add(lease.propertyId);
      if (
        state.scheduledTasks.filter(
          (task) =>
            task.kind === "property_rent" && task.leaseId === lease.leaseId,
        ).length !== 1
      )
        return false;
      if (lease.tenantId === state.playerId) {
        heldDepositCents += lease.depositHeldCents;
        if (!Number.isSafeInteger(heldDepositCents)) return false;
      } else if (
        lease.landlordId === state.playerId &&
        lease.tenantProfileId !== null
      ) {
        tenantDepositEscrowCents += lease.depositHeldCents;
        if (!Number.isSafeInteger(tenantDepositEscrowCents)) return false;
      }
    } else if (lease.depositHeldCents !== 0) {
      return false;
    }
    if (lease.tenantId === state.playerId) {
      totalArrearsCents += lease.arrearsCents;
      if (!Number.isSafeInteger(totalArrearsCents)) return false;
    } else if (lease.landlordId === state.playerId && lease.tenantProfileId) {
      rentReceivableCents += lease.arrearsCents;
      if (!Number.isSafeInteger(rentReceivableCents)) return false;
    }
    leaseIds.add(lease.leaseId);
  }

  for (const property of realEstate.properties) {
    if (activePropertyIds.has(property.propertyId) && property.forLease)
      return false;
  }
  return (
    totalArrearsCents === realEstate.arrearsCents &&
    rentReceivableCents === realEstate.rentReceivablesCents &&
    state.accounts["account.player.property_arrears"]?.balanceCents ===
      -realEstate.arrearsCents &&
    state.accounts["account.asset.lease_deposits"]?.balanceCents ===
      heldDepositCents &&
    state.accounts["account.asset.property_tenant_deposit_escrow"]
      ?.balanceCents === tenantDepositEscrowCents &&
    state.accounts["account.liability.property_tenant_deposits"]
      ?.balanceCents === -tenantDepositEscrowCents &&
    state.accounts["account.asset.property_rent_receivable"]?.balanceCents ===
      rentReceivableCents &&
    validateRentClaims(state) &&
    validateOwnedResidence(state, properties) &&
    state.accounts["account.asset.properties"]?.balanceCents ===
      ownedBookValueCents &&
    ORGANIZATION_DEFINITIONS.every((definition) => {
      const accountId =
        "account.organization." +
        definition.organizationId +
        ".property_assets";
      return (
        (organizationBookValues.get(definition.organizationId) ?? 0) ===
        state.accounts[accountId]?.balanceCents
      );
    })
  );
}

function validateRentClaims(state: GameState): boolean {
  const claimIds = new Set<string>();
  for (const claim of state.realEstate.rentClaims) {
    const lease = state.realEstate.leases.find(
      (entry) => entry.leaseId === claim.leaseId,
    );
    if (
      claimIds.has(claim.claimId) ||
      !claim.claimId.trim() ||
      !lease ||
      lease.landlordId !== state.playerId ||
      !Number.isSafeInteger(claim.amountCents) ||
      claim.amountCents <= 0 ||
      !Number.isSafeInteger(claim.filedMinute) ||
      claim.filedMinute < 0 ||
      claim.filedMinute > state.clockMinute ||
      !Number.isSafeInteger(claim.dueMinute) ||
      claim.dueMinute <= claim.filedMinute ||
      (claim.status !== "open" && claim.status !== "resolved") ||
      (claim.status === "open" && claim.outcome !== null) ||
      (claim.status === "resolved" &&
        claim.outcome !== "recovered" &&
        claim.outcome !== "written_off")
    )
      return false;
    const tasks = state.scheduledTasks.filter(
      (task) =>
        task.kind === "property_rent_claim_resolution" &&
        task.claimId === claim.claimId,
    );
    if (
      (claim.status === "open" &&
        (claim.dueMinute <= state.clockMinute ||
          tasks.length !== 1 ||
          tasks[0]?.dueMinute !== claim.dueMinute)) ||
      (claim.status === "resolved" && tasks.length !== 0)
    )
      return false;
    claimIds.add(claim.claimId);
  }
  return true;
}

function validateOwnedResidence(
  state: GameState,
  properties: Map<string, (typeof state.realEstate.properties)[number]>,
): boolean {
  const homePropertyId = state.personal.homePropertyId;
  if (homePropertyId === null) return true;
  const home = properties.get(homePropertyId);
  const definition = PROPERTY_DEFINITIONS.find(
    (entry) => entry.id === homePropertyId,
  );
  return Boolean(
    home &&
    definition?.propertyTypeId === "property-type.residential" &&
    home.ownerId === state.playerId &&
    !home.forLease &&
    !state.realEstate.leases.some(
      (lease) =>
        lease.propertyId === homePropertyId && lease.status === "active",
    ) &&
    !state.businessState.businesses.some(
      (business) =>
        business.propertyId === homePropertyId && business.status === "active",
    ) &&
    !state.territoryState.developmentProjects.some(
      (project) =>
        project.propertyId === homePropertyId && project.status === "building",
    ),
  );
}

function validatePersonalState(state: GameState): boolean {
  const personal = state.personal;
  if (
    !personal ||
    typeof personal.playerName !== "string" ||
    personal.playerName.trim().length < 1 ||
    personal.playerName.length > 80 ||
    !["casual", "standard", "ruthless", "hardcore"].includes(
      personal.difficulty,
    ) ||
    !Object.hasOwn(HOUSING_DEFINITIONS, personal.housingId) ||
    (personal.homePropertyId !== null &&
      typeof personal.homePropertyId !== "string") ||
    !Number.isSafeInteger(personal.arrearsCents) ||
    personal.arrearsCents < 0 ||
    !Number.isSafeInteger(personal.streetReputation) ||
    personal.streetReputation < 0 ||
    personal.streetReputation > 100 ||
    !Number.isSafeInteger(personal.nextOfferRefreshMinute) ||
    personal.nextOfferRefreshMinute <= state.clockMinute
  )
    return false;
  if (
    state.accounts["account.player.arrears"]?.balanceCents !==
    -personal.arrearsCents
  )
    return false;
  const contacts = new Set<string>();
  for (const contact of personal.contacts) {
    if (
      contacts.has(contact.id) ||
      !CONTACT_DEFINITIONS.some(
        (definition) =>
          definition.id === contact.id &&
          definition.namePool.includes(contact.name) &&
          definition.role === contact.role,
      ) ||
      !Number.isSafeInteger(contact.metMinute) ||
      contact.metMinute < 0 ||
      contact.metMinute > state.clockMinute
    )
      return false;
    contacts.add(contact.id);
  }
  const offers = new Set<string>();
  for (const offer of personal.offers) {
    if (
      offers.has(offer.offerId) ||
      !JOB_DEFINITIONS.some(
        (job) => job.id === offer.definitionId && !job.guaranteedFallback,
      ) ||
      !Number.isSafeInteger(offer.expiresAtMinute) ||
      offer.expiresAtMinute <= state.clockMinute
    )
      return false;
    offers.add(offer.offerId);
  }
  const operationIds = new Set<string>();
  let activeOperations = 0;
  for (const operation of personal.operations) {
    if (
      operationIds.has(operation.operationId) ||
      !JOB_DEFINITIONS.some((job) => job.id === operation.jobDefinitionId) ||
      (operation.status !== "active" && operation.status !== "completed") ||
      !Number.isSafeInteger(operation.startedMinute) ||
      !Number.isSafeInteger(operation.dueMinute) ||
      operation.startedMinute < 0 ||
      operation.dueMinute <= operation.startedMinute ||
      !Number.isSafeInteger(operation.rewardCents) ||
      operation.rewardCents <= 0 ||
      (operation.status === "active" && operation.settlementId !== null) ||
      (operation.status === "completed" &&
        (operation.settlementId !== `settlement:${operation.operationId}` ||
          !hasAppliedRequestId(
            state.appliedRequestIds,
            operation.settlementId,
          )))
    )
      return false;
    if (operation.status === "active") activeOperations += 1;
    operationIds.add(operation.operationId);
  }
  if (activeOperations > 1) return false;
  const vehicleIds = new Set<string>();
  for (const vehicle of personal.vehicles) {
    const definition = VEHICLE_DEFINITIONS.find(
      (entry) => entry.id === vehicle.definitionId,
    );
    if (
      vehicleIds.has(vehicle.vehicleId) ||
      !definition ||
      ![0, 1].includes(vehicle.upgradeLevel) ||
      (vehicle.upgradeLevel === 1 && !definition.upgrade) ||
      vehicle.cargoCapacityUnits !==
        definition.cargoCapacityUnits +
          vehicle.upgradeLevel *
            (definition.upgrade?.additionalCargoUnits ?? 0) ||
      !Number.isSafeInteger(vehicle.condition) ||
      vehicle.condition < 0 ||
      vehicle.condition > 100 ||
      (vehicle.assignedOperationId !== null &&
        !state.workforceState.operations.some(
          (o) =>
            o.operationId === vehicle.assignedOperationId &&
            o.status === "active" &&
            o.vehicleId === vehicle.vehicleId,
        )) ||
      !Number.isSafeInteger(vehicle.purchasedMinute) ||
      vehicle.purchasedMinute < 0 ||
      vehicle.purchasedMinute > state.clockMinute
    )
      return false;
    vehicleIds.add(vehicle.vehicleId);
  }
  return true;
}

function invalid<T = never>(
  code: DomainError["code"],
  message: string,
): Result<T> {
  return { ok: false, error: { code, message } };
}
