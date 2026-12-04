export type Account = {
  id: string;
  currency: "USD";
  balanceCents: number;
};

export type Posting = {
  accountId: string;
  deltaCents: number;
};

export type JournalTransaction = {
  id: string;
  minute: number;
  cause: "opening_balance" | "transfer" | "scheduled_credit";
  requestId: string;
  postings: Posting[];
};

export type ScheduledTask = {
  id: string;
  dueMinute: number;
  phase: number;
  kind: "credit";
  accountId: string;
  amountCents: number;
};

export type GameState = {
  stateVersion: 1;
  revision: number;
  clockMinute: number;
  playerId: string;
  rng: { algorithm: "xorshift32"; version: 1; state: number };
  nextId: number;
  accounts: Record<string, Account>;
  journal: JournalTransaction[];
  appliedRequestIds: string[];
  scheduledTasks: ScheduledTask[];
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
  | "INVALID_SEED";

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
