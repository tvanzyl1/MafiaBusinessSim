export type Account = {
  id: string;
  currency: "USD";
  balanceCents: number;
};

export type GameDifficulty = "casual" | "standard" | "ruthless" | "hardcore";

export type Posting = {
  accountId: string;
  deltaCents: number;
};

export type JournalTransaction = {
  id: string;
  minute: number;
  cause:
    | "opening_balance"
    | "transfer"
    | "scheduled_credit"
    | "job_payment"
    | "vehicle_purchase"
    | "vehicle_upgrade"
    | "loan_disbursement"
    | "loan_installment"
    | "loan_installment_missed"
    | "loan_arrears_payment"
    | "daily_expense"
    | "expense_arrear"
    | "arrears_payment"
    | "property_purchase"
    | "property_sale"
    | "property_lease_deposit"
    | "property_tenant_deposit"
    | "property_rent"
    | "property_rent_arrear"
    | "property_arrears_payment"
    | "property_deposit_refund"
    | "property_deposit_offset"
    | "property_rent_income"
    | "property_rent_claim_fee"
    | "property_rent_claim_recovery"
    | "property_rent_claim_writeoff"
    | "property_maintenance"
    | "property_sale_gain"
    | "business_establishment"
    | "business_supply_purchase"
    | "business_funding"
    | "business_owner_withdrawal"
    | "business_trade"
    | "business_operating_cost"
    | "business_maintenance"
    | "business_arrears_payment"
    | "business_upgrade"
    | "business_closure"
    | "business_sale"
    | "employee_payroll"
    | "payroll_arrears_payment"
    | "vehicle_maintenance"
    | "supply_run_order"
    | "supply_run_cancel"
    | "supply_run_loss"
    | "external_delivery_fee"
    | "event_resolution"
    | "police_fine"
    | "organization_transfer"
    | "rival_capitalization"
    | "development_reservation"
    | "property_development"
    | "minor_faction_capitalization"
    | "minor_faction_upkeep"
    | "minor_faction_collapse"
    | "campaign_reward";
  requestId: string;
  postings: Posting[];
};

export type ArchivedLedgerMonth = {
  monthIndex: number;
  transactionCount: number;
  transactionCountsByCause: Partial<
    Record<JournalTransaction["cause"], number>
  >;
  postingTotals: Record<string, number>;
  postingTotalsByCause: Partial<
    Record<JournalTransaction["cause"], Record<string, number>>
  >;
};

export type JournalArchive = {
  archivedTransactionCount: number;
  throughMinute: number;
  openingBalances: Record<string, number>;
  months: ArchivedLedgerMonth[];
  pinnedTransactions: JournalTransaction[];
};

export type CreditTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "credit";
  accountId: string;
  amountCents: number;
};

export type OperationCompletionTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "operation_completion";
  operationId: string;
};

export type DailyExpenseTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "daily_expense";
  expense: "rent" | "living";
};

export type OfferRefreshTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "offer_refresh";
};

export type PropertyRentTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "property_rent";
  leaseId: string;
};
export type PropertyRentClaimTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "property_rent_claim_resolution";
  claimId: string;
};

export type BusinessHourTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "business_hour";
  businessId: string;
};

export type EmployeePayrollTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "employee_payroll";
  employeeId: string;
};

export type SupplyRunCompletionTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "supply_run_completion";
  operationId: string;
};

export type EventCheckTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "event_check";
};
export type EventDeadlineTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "event_deadline";
  eventId: string;
};
export type HeatRecoveryTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "heat_recovery";
};
export type PoliceClosureEndTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "police_closure_end";
  closureId: string;
};
export type RivalDecisionTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "rival_decision";
};
export type TerritoryUpdateTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "territory_update";
};
export type DevelopmentCompletionTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "development_completion";
  propertyId: string;
};
export type ManagementReviewTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "management_review";
};
export type CampaignReviewTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "campaign_review";
};
export type LoanInstallmentTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "loan_installment";
  loanId: string;
  installmentNumber: number;
};

export type EventTargetType = "player" | "business" | "vehicle" | "district";
export type EventInstance = {
  eventId: string;
  definitionId: string;
  targetType: EventTargetType;
  targetId: string;
  createdMinute: number;
  dueMinute: number | null;
  status: "pending" | "resolved" | "cancelled";
  selectedChoiceId: string | null;
  settlementId: string | null;
  chainDepth: number;
  deferredOffline: boolean;
};
export type NewsEntry = {
  newsId: string;
  minute: number;
  headline: string;
  body: string;
  eventId: string | null;
};
export type Investigation = {
  caseId: string;
  targetType: EventTargetType;
  targetId: string;
  severity: 1 | 2 | 3;
  openedMinute: number;
  status: "active" | "resolved";
};
export type PoliceClosure = {
  closureId: string;
  businessId: string;
  eventId: string;
  dueMinute: number;
  restoreOpen: boolean;
  status: "active" | "ended";
};
export type EventSystemState = {
  events: EventInstance[];
  news: NewsEntry[];
  cooldowns: Record<string, number>;
  playerHeat: number;
  businessHeat: Record<string, number>;
  districtHeat: Record<string, number>;
  investigations: Investigation[];
  closures: PoliceClosure[];
  suspendedTargetIds: string[];
  nextEventNumber: number;
  nextCaseNumber: number;
};

export type OrganizationRank =
  | "associate"
  | "member"
  | "soldier"
  | "captain"
  | "lieutenant"
  | "underboss"
  | "boss";
export type OrganizationPermission =
  "invite" | "assign" | "promote" | "treasury";
export type OrganizationInstance = {
  organizationId: string;
  definitionId: string | null;
  name: string;
  kind: "faction" | "player_founded";
  status: "active" | "dissolved";
  createdMinute: number;
  leaderMemberId: string;
  basePropertyId: string | null;
  treasuryAccountId: string;
  propertyAssetAccountId: string;
};
export type OrganizationMember = {
  memberId: string;
  organizationId: string;
  personId: string;
  displayName: string;
  rank: OrganizationRank;
  status: "active" | "left";
  joinedMinute: number;
  leftMinute: number | null;
  permissions: OrganizationPermission[];
  assignedDistrictId: string | null;
};
export type OrganizationRelationship = {
  organizationId: string;
  personId: string;
  score: number;
};
export type OrganizationState = {
  organizations: OrganizationInstance[];
  members: OrganizationMember[];
  relationships: OrganizationRelationship[];
  nextOrganizationNumber: number;
  nextMemberNumber: number;
};

export type RivalFactionRuntime = {
  organizationId: string;
  status: "active" | "insolvent";
  decisionCount: number;
  lastDecisionMinute: number;
  lastAction:
    | "none"
    | "hold"
    | "buy_property"
    | "establish_business"
    | "restock"
    | "insolvent";
  lastReason: string;
};
export type RivalEconomyState = {
  factions: RivalFactionRuntime[];
  nextDecisionMinute: number;
  nextMarketRefreshMinute: number;
  districtDemandBps: Record<string, number>;
  districtAssetPriceBps: Record<string, number>;
  supplierPriceBps: Record<string, number>;
};

export type FactionRelationshipState = "allied" | "neutral" | "dispute";
export type FactionRelationship = {
  firstOrganizationId: string;
  secondOrganizationId: string;
  score: number;
  state: FactionRelationshipState;
};
export type MinorFactionRuntime = {
  organizationId: string;
  name: string;
  districtId: string;
  emergedMinute: number;
  status: "active" | "collapsed";
  treasuryAccountId: string;
};
export type DistrictInfluenceState = {
  scores: Record<string, number>;
  shares: Record<string, number>;
  dominantOrganizationId: string | null;
  contested: boolean;
};
export type DevelopmentProject = {
  propertyId: string;
  ownerId: string;
  startedMinute: number;
  dueMinute: number;
  costCents: number;
  status: "building" | "completed";
  settlementId: string | null;
};
export type TerritoryState = {
  nextUpdateMinute: number;
  nextMinorEmergenceMinute: number;
  minorFactions: MinorFactionRuntime[];
  factionRelationships: FactionRelationship[];
  districtInfluence: Record<string, DistrictInfluenceState>;
  districtPopulationUnits: Record<string, number>;
  developmentProjects: DevelopmentProject[];
};

export type BusinessInstance = {
  businessId: string;
  name: string;
  definitionId: string;
  propertyId: string;
  ownerId: string;
  status: "active" | "closed" | "sold";
  establishedMinute: number;
  isOpen: boolean;
  pricePerCustomerCents: number;
  stockUnits: number;
  stockCostCents: number;
  staffingUnits: 0 | 1;
  upgradeLevel: number;
  equipmentCondition: number;
  arrearsCents: number;
  nextTradeMinute: number;
  customersServed: number;
  revenueCents: number;
  costOfGoodsCents: number;
  operatingCostCents: number;
  assignedEmployeeIds: string[];
  inboundUnits: number;
  inboundCostCents: number;
};

export type BusinessState = {
  businesses: BusinessInstance[];
  nextBusinessNumber: number;
  totalArrearsCents: number;
};

export type EmployeeInstance = {
  employeeId: string;
  definitionId: string;
  role:
    | "worker"
    | "driver"
    | "security"
    | "supervisor"
    | "business_manager"
    | "division_manager";
  status: "active" | "dismissed";
  hiredMinute: number;
  assignedBusinessId: string | null;
  assignedOperationId: string | null;
  nextPayrollMinute: number | null;
  payrollArrearsCents: number;
};

export type SupplyRunOperation = {
  operationId: string;
  businessId: string;
  resourceId: string;
  units: number;
  unitCostCents: number;
  reservedCostCents: number;
  deliveryFeeCents: number;
  method: "own" | "external";
  driverEmployeeId: string | null;
  vehicleId: string | null;
  startedMinute: number;
  dueMinute: number;
  plannedOutcome: "delivered" | "partial" | "delayed" | "lost";
  delayCount: number;
  status: "active" | "completed" | "cancelled";
  settlementId: string | null;
};

export type WorkforceState = {
  employees: EmployeeInstance[];
  operations: SupplyRunOperation[];
  nextOperationNumber: number;
  payrollArrearsCents: number;
  supplierStock: Record<string, number>;
};

export type ManagementDivision = "retail" | "service";
export type BusinessManagementPolicy = {
  businessId: string;
  managerEmployeeId: string;
  division: ManagementDivision;
  enabled: boolean;
  autoReorder: boolean;
  autoRepair: boolean;
  autoReplaceWorker: boolean;
  autoPrice: boolean;
  reorderThresholdUnits: number;
  reorderTargetUnits: number;
  repairConditionThreshold: number;
  minimumPriceCents: number;
  maximumPriceCents: number;
  dailyBudgetCents: number;
};
export type ManagementException = {
  exceptionId: string;
  businessId: string;
  action: "manager_missing" | "reorder" | "repair" | "replacement";
  reason: string;
  createdMinute: number;
  status: "open" | "resolved";
};
export type ManagementBudgetUsage = {
  businessId: string;
  dayStartMinute: number;
  spentCents: number;
};
export type ManagementState = {
  policies: BusinessManagementPolicy[];
  exceptions: ManagementException[];
  budgetUsage: ManagementBudgetUsage[];
  nextReviewMinute: number;
};

export type CampaignCompletion = {
  objectiveId: string;
  pathId: string;
  completedMinute: number;
  rewardCents: number;
  rewardTransactionId: string;
};
export type AchievementUnlock = {
  achievementId: string;
  unlockedMinute: number;
};
export type CampaignArcStepCompletion = {
  arcId: string;
  stepId: string;
  completedMinute: number;
};
export type CampaignState = {
  completions: CampaignCompletion[];
  achievements: AchievementUnlock[];
  contactArcSteps: CampaignArcStepCompletion[];
  lifetimeIncomeCents: number;
  journalCursor: number;
  influenceSinceMinute: Record<string, number>;
  nextReviewMinute: number;
};
export type LoanInstance = {
  loanId: string;
  principalCents: number;
  outstandingPrincipalCents: number;
  arrearsCents: number;
  installmentsProcessed: number;
  startedMinute: number;
  nextPaymentMinute: number | null;
  disbursementTransactionId: string;
  status: "active" | "paid";
};
export type LoanState = { loans: LoanInstance[]; nextLoanNumber: number };

export type ScheduledTask =
  | CreditTask
  | OperationCompletionTask
  | DailyExpenseTask
  | OfferRefreshTask
  | PropertyRentTask
  | PropertyRentClaimTask
  | BusinessHourTask
  | EmployeePayrollTask
  | SupplyRunCompletionTask
  | EventCheckTask
  | EventDeadlineTask
  | HeatRecoveryTask
  | PoliceClosureEndTask
  | RivalDecisionTask
  | TerritoryUpdateTask
  | DevelopmentCompletionTask
  | ManagementReviewTask
  | CampaignReviewTask
  | LoanInstallmentTask;

export type ContactInstance = {
  id: string;
  name: string;
  role: string;
  metMinute: number;
};

export type JobOffer = {
  offerId: string;
  definitionId: string;
  expiresAtMinute: number;
};

export type PersonalOperation = {
  operationId: string;
  jobDefinitionId: string;
  startedMinute: number;
  dueMinute: number;
  rewardCents: number;
  status: "active" | "completed";
  settlementId: string | null;
};

export type VehicleInstance = {
  vehicleId: string;
  definitionId: string;
  purchasedMinute: number;
  cargoCapacityUnits: number;
  upgradeLevel: 0 | 1;
  condition: number;
  assignedOperationId: string | null;
};

export type PersonalState = {
  playerName: string;
  streetReputation: number;
  difficulty: GameDifficulty;
  housingId: "housing.southside-apartment" | "housing.motel";
  homePropertyId: string | null;
  arrearsCents: number;
  contacts: ContactInstance[];
  offers: JobOffer[];
  operations: PersonalOperation[];
  vehicles: VehicleInstance[];
  nextOfferRefreshMinute: number;
};

export type PropertyState = {
  propertyId: string;
  ownerId: string;
  forSale: boolean;
  forLease: boolean;
  bookValueCents: number;
  condition: number;
  purchaseMarketIndexBps: number;
  developedTypeId: string | null;
};

export type PropertyLease = {
  leaseId: string;
  propertyId: string;
  landlordId: string;
  tenantId: string;
  tenantName: string;
  tenantProfileId: string | null;
  dailyRentCents: number;
  startedMinute: number;
  endsAtMinute: number;
  nextRentMinute: number;
  depositHeldCents: number;
  arrearsCents: number;
  status: "active" | "ended";
};

export type PropertyRentClaim = {
  claimId: string;
  leaseId: string;
  amountCents: number;
  filedMinute: number;
  dueMinute: number;
  status: "open" | "resolved";
  outcome: "recovered" | "written_off" | null;
};

export type RealEstateState = {
  properties: PropertyState[];
  leases: PropertyLease[];
  arrearsCents: number;
  rentReceivablesCents: number;
  rentClaims: PropertyRentClaim[];
};

export type GameState = {
  stateVersion: 9 | 10 | 11 | 12 | 13 | 14 | 15;
  revision: number;
  clockMinute: number;
  playerId: string;
  rng: { algorithm: "xorshift32"; version: 1; state: number };
  nextId: number;
  accounts: Record<string, Account>;
  journal: JournalTransaction[];
  journalArchive: JournalArchive;
  appliedRequestIds: string[];
  scheduledTasks: ScheduledTask[];
  personal: PersonalState;
  realEstate: RealEstateState;
  businessState: BusinessState;
  workforceState: WorkforceState;
  eventSystem: EventSystemState;
  organizationState: OrganizationState;
  rivalEconomyState: RivalEconomyState;
  territoryState: TerritoryState;
  managementState: ManagementState;
  campaignState: CampaignState;
  loanState: LoanState;
};

export type DomainErrorCode =
  | "INVALID_AMOUNT"
  | "INVALID_ACCOUNT"
  | "INSUFFICIENT_FUNDS"
  | "INVALID_REQUEST_ID"
  | "DUPLICATE_REQUEST"
  | "INVALID_TIME"
  | "INVALID_TASK"
  | "OVERFLOW"
  | "INVALID_SEED"
  | "INVALID_JOB"
  | "ACTIVE_OPERATION"
  | "INVALID_VEHICLE"
  | "INVALID_HOUSING"
  | "INVALID_PROPERTY"
  | "INVALID_LEASE"
  | "INVALID_BUSINESS"
  | "INVALID_INVENTORY"
  | "INVALID_EMPLOYEE"
  | "INVALID_OPERATION";

export type DomainError = { code: DomainErrorCode; message: string };
export type Result<T> =
  { ok: true; value: T } | { ok: false; error: DomainError };

export type TransferCommand = {
  type: "transfer";
  requestId: string;
  fromAccountId: string;
  toAccountId: string;
  amountCents: number;
};

export type ScheduleCreditCommand = {
  type: "scheduleCredit";
  requestId: string;
  dueMinute: number;
  phase: number;
  accountId: string;
  amountCents: number;
};

export type StartJobCommand = {
  type: "startJob";
  requestId: string;
  offerId: string;
};

export type PurchaseVehicleCommand = {
  type: "purchaseVehicle";
  requestId: string;
  vehicleDefinitionId: string;
};
export type UpgradeVehicleCommand = {
  type: "upgradeVehicle";
  requestId: string;
  vehicleId: string;
};

export type ChangeHousingCommand = {
  type: "changeHousing";
  requestId: string;
  housingId: PersonalState["housingId"];
};

export type PayArrearsCommand = {
  type: "payArrears";
  requestId: string;
  amountCents: number;
};

export type BuyPropertyCommand = {
  type: "buyProperty";
  requestId: string;
  propertyId: string;
};

export type SellPropertyCommand = {
  type: "sellProperty";
  requestId: string;
  propertyId: string;
};

export type LeasePropertyCommand = {
  type: "leaseProperty";
  requestId: string;
  propertyId: string;
};
export type ListOwnedPropertyCommand = {
  type: "listOwnedProperty";
  requestId: string;
  propertyId: string;
  listed: boolean;
};
export type LeaseToTenantCommand = {
  type: "leaseToTenant";
  requestId: string;
  propertyId: string;
  tenantProfileId: string;
};
export type OccupyOwnedPropertyCommand = {
  type: "occupyOwnedProperty";
  requestId: string;
  propertyId: string;
};
export type LeaveOwnedHomeCommand = {
  type: "leaveOwnedHome";
  requestId: string;
};
export type RepairPropertyCommand = {
  type: "repairProperty";
  requestId: string;
  propertyId: string;
};
export type FilePropertyRentClaimCommand = {
  type: "filePropertyRentClaim";
  requestId: string;
  leaseId: string;
};

export type PayPropertyArrearsCommand = {
  type: "payPropertyArrears";
  requestId: string;
  amountCents: number;
};

export type PropertyCommand =
  | BuyPropertyCommand
  | SellPropertyCommand
  | LeasePropertyCommand
  | ListOwnedPropertyCommand
  | LeaseToTenantCommand
  | OccupyOwnedPropertyCommand
  | LeaveOwnedHomeCommand
  | RepairPropertyCommand
  | FilePropertyRentClaimCommand
  | PayPropertyArrearsCommand;

export type EstablishBusinessCommand = {
  type: "establishBusiness";
  requestId: string;
  propertyId: string;
  definitionId: string;
  name?: string;
};

export type RenameBusinessCommand = {
  type: "renameBusiness";
  requestId: string;
  businessId: string;
  name: string;
};

export type PurchaseBusinessSupplyCommand = {
  type: "purchaseBusinessSupply";
  requestId: string;
  businessId: string;
  units: number;
};

export type FundBusinessCommand = {
  type: "fundBusiness";
  requestId: string;
  businessId: string;
  amountCents: number;
};

export type WithdrawBusinessFundsCommand = {
  type: "withdrawBusinessFunds";
  requestId: string;
  businessId: string;
  amountCents: number;
};

export type SetBusinessPriceCommand = {
  type: "setBusinessPrice";
  requestId: string;
  businessId: string;
  pricePerCustomerCents: number;
};

export type SetBusinessOpenCommand = {
  type: "setBusinessOpen";
  requestId: string;
  businessId: string;
  isOpen: boolean;
};

export type SetBusinessStaffingCommand = {
  type: "setBusinessStaffing";
  requestId: string;
  businessId: string;
  staffingUnits: 0 | 1;
};

export type UpgradeBusinessCommand = {
  type: "upgradeBusiness";
  requestId: string;
  businessId: string;
};

export type CloseBusinessCommand = {
  type: "closeBusiness";
  requestId: string;
  businessId: string;
};

export type PayBusinessArrearsCommand = {
  type: "payBusinessArrears";
  requestId: string;
  businessId: string;
  amountCents: number;
};

export type SellBusinessCommand = {
  type: "sellBusiness";
  requestId: string;
  businessId: string;
};

export type BusinessCommand =
  | EstablishBusinessCommand
  | RenameBusinessCommand
  | PurchaseBusinessSupplyCommand
  | FundBusinessCommand
  | WithdrawBusinessFundsCommand
  | SetBusinessPriceCommand
  | SetBusinessOpenCommand
  | SetBusinessStaffingCommand
  | UpgradeBusinessCommand
  | CloseBusinessCommand
  | PayBusinessArrearsCommand
  | SellBusinessCommand;

export type RecruitEmployeeCommand = {
  type: "recruitEmployee";
  requestId: string;
  definitionId: string;
};

export type AssignEmployeeCommand = {
  type: "assignEmployee";
  requestId: string;
  employeeId: string;
  businessId: string | null;
};

export type DismissEmployeeCommand = {
  type: "dismissEmployee";
  requestId: string;
  employeeId: string;
};

export type PayPayrollArrearsCommand = {
  type: "payPayrollArrears";
  requestId: string;
  employeeId: string;
  amountCents: number;
};

export type MaintainVehicleCommand = {
  type: "maintainVehicle";
  requestId: string;
  vehicleId: string;
};

export type StartSupplyRunCommand = {
  type: "startSupplyRun";
  requestId: string;
  businessId: string;
  units: number;
  method: "own" | "external";
  driverEmployeeId?: string;
  vehicleId?: string;
};

export type CancelSupplyRunCommand = {
  type: "cancelSupplyRun";
  requestId: string;
  operationId: string;
};

export type WorkforceCommand =
  | RecruitEmployeeCommand
  | AssignEmployeeCommand
  | DismissEmployeeCommand
  | PayPayrollArrearsCommand
  | MaintainVehicleCommand
  | StartSupplyRunCommand
  | CancelSupplyRunCommand;

export type ResolveEventCommand = {
  type: "resolveEvent";
  requestId: string;
  eventId: string;
  choiceId: string;
};
export type ResolveInvestigationCommand = {
  type: "resolveInvestigation";
  requestId: string;
  caseId: string;
  choice: "counsel" | "cooperate" | "contest";
};
export type EventCommand = ResolveEventCommand | ResolveInvestigationCommand;

export type JoinOrganizationCommand = {
  type: "joinOrganization";
  requestId: string;
  organizationId: string;
};
export type LeaveOrganizationCommand = {
  type: "leaveOrganization";
  requestId: string;
};
export type FoundOrganizationCommand = {
  type: "foundOrganization";
  requestId: string;
  name: string;
  basePropertyId: string;
  recruitContactId: string;
};
export type RecruitOrganizationMemberCommand = {
  type: "recruitOrganizationMember";
  requestId: string;
  organizationId: string;
  contactId: string;
};
export type AssignOrganizationMemberCommand = {
  type: "assignOrganizationMember";
  requestId: string;
  organizationId: string;
  memberId: string;
  districtId: string | null;
};
export type PromoteOrganizationMemberCommand = {
  type: "promoteOrganizationMember";
  requestId: string;
  organizationId: string;
  memberId: string;
};
export type PromotePlayerMembershipCommand = {
  type: "promotePlayerMembership";
  requestId: string;
  organizationId: string;
};
export type TransferOrganizationFundsCommand = {
  type: "transferOrganizationFunds";
  requestId: string;
  organizationId: string;
  amountCents: number;
  direction: "to_organization" | "to_player";
};
export type OrganizationCommand =
  | JoinOrganizationCommand
  | LeaveOrganizationCommand
  | FoundOrganizationCommand
  | RecruitOrganizationMemberCommand
  | AssignOrganizationMemberCommand
  | PromoteOrganizationMemberCommand
  | PromotePlayerMembershipCommand
  | TransferOrganizationFundsCommand;

export type DevelopPropertyCommand = {
  type: "developProperty";
  requestId: string;
  propertyId: string;
};
export type DevelopmentCommand = DevelopPropertyCommand;

export type ConfigureBusinessManagementCommand = {
  type: "configureBusinessManagement";
  requestId: string;
  businessId: string;
  managerEmployeeId: string;
  enabled: boolean;
  autoReorder: boolean;
  autoRepair: boolean;
  autoReplaceWorker: boolean;
  autoPrice: boolean;
  reorderThresholdUnits: number;
  reorderTargetUnits: number;
  repairConditionThreshold: number;
  minimumPriceCents: number;
  maximumPriceCents: number;
  dailyBudgetCents: number;
};
export type ResolveManagementExceptionCommand = {
  type: "resolveManagementException";
  requestId: string;
  exceptionId: string;
};
export type ManagementCommand =
  ConfigureBusinessManagementCommand | ResolveManagementExceptionCommand;

export type TakeLoanCommand = {
  type: "takeLoan";
  requestId: string;
  amountCents: number;
};
export type PayLoanArrearsCommand = {
  type: "payLoanArrears";
  requestId: string;
  loanId: string;
  amountCents: number;
};
export type LoanCommand = TakeLoanCommand | PayLoanArrearsCommand;

export type PersonalCommand =
  | StartJobCommand
  | PurchaseVehicleCommand
  | UpgradeVehicleCommand
  | ChangeHousingCommand
  | PayArrearsCommand;
