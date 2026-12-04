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
    | "daily_expense"
    | "expense_arrear"
    | "arrears_payment";
  requestId: string;
  postings: Posting[];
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

export type ScheduledTask =
  CreditTask | OperationCompletionTask | DailyExpenseTask | OfferRefreshTask;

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
};

export type PersonalState = {
  playerName: string;
  difficulty: GameDifficulty;
  housingId: "housing.southside-apartment" | "housing.motel";
  arrearsCents: number;
  contacts: ContactInstance[];
  offers: JobOffer[];
  operations: PersonalOperation[];
  vehicles: VehicleInstance[];
  nextOfferRefreshMinute: number;
};

export type GameState = {
  stateVersion: 2;
  revision: number;
  clockMinute: number;
  playerId: string;
  rng: { algorithm: "xorshift32"; version: 1; state: number };
  nextId: number;
  accounts: Record<string, Account>;
  journal: JournalTransaction[];
  appliedRequestIds: string[];
  scheduledTasks: ScheduledTask[];
  personal: PersonalState;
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
  | "INVALID_HOUSING";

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

export type PersonalCommand =
  | StartJobCommand
  | PurchaseVehicleCommand
  | ChangeHousingCommand
  | PayArrearsCommand;
