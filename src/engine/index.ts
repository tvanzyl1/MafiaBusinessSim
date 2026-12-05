export { createRng, nextUint32 } from "./rng";
export { createInitialState } from "./state";
export { validateState } from "./validate";
export {
  campaignPredicateSatisfied,
  evaluateCampaign,
  getCampaignDashboardData,
  getCityRankings,
  validateCampaignRuntimeContent,
} from "./campaign";
export { getFinancialReport, validateLoanState } from "./loans";
export {
  LOAN_APR_BPS,
  LOAN_INSTALLMENT_COUNT,
  LOAN_MAX_PRINCIPAL_CENTS,
  LOAN_MONTH_MINUTES,
} from "./loans";
export type { FinancialReport } from "./loans";
export type * from "./types";

import { advanceTime, scheduleCredit, transfer } from "./commands";
import { executePersonalCommand } from "./personal";
import { executePropertyCommand } from "./realEstate";
import { executeBusinessCommand } from "./businesses";
import { executeWorkforceCommand } from "./workforce";
import { executeEventCommand } from "./events";
import { executeOrganizationCommand } from "./organizations";
import { executeDevelopmentCommand } from "./development";
import { executeManagementCommand } from "./management";
import { evaluateCampaign } from "./campaign";
import { executeLoanCommand } from "./loans";
import { validateState } from "./validate";
import type {
  GameState,
  Result,
  ScheduleCreditCommand,
  TransferCommand,
  PersonalCommand,
  PropertyCommand,
  BusinessCommand,
  WorkforceCommand,
  EventCommand,
  OrganizationCommand,
  DevelopmentCommand,
  ManagementCommand,
  LoanCommand,
} from "./types";

export type Command =
  | TransferCommand
  | ScheduleCreditCommand
  | PersonalCommand
  | PropertyCommand
  | BusinessCommand
  | WorkforceCommand
  | EventCommand
  | OrganizationCommand
  | DevelopmentCommand
  | ManagementCommand
  | LoanCommand;

export function execute(state: GameState, command: Command): Result<GameState> {
  const current = validateState(state);
  if (!current.ok) return current;
  const result =
    command.type === "transfer"
      ? transfer(state, command)
      : command.type === "scheduleCredit"
        ? scheduleCredit(state, command)
        : isLoanCommand(command)
          ? executeLoanCommand(state, command)
          : isDevelopmentCommand(command)
            ? executeDevelopmentCommand(state, command)
            : isManagementCommand(command)
              ? executeManagementCommand(state, command)
              : isPropertyCommand(command)
                ? executePropertyCommand(state, command)
                : isBusinessCommand(command)
                  ? executeBusinessCommand(state, command)
                  : isWorkforceCommand(command)
                    ? executeWorkforceCommand(state, command)
                    : isEventCommand(command)
                      ? executeEventCommand(state, command)
                      : isOrganizationCommand(command)
                        ? executeOrganizationCommand(state, command)
                        : executePersonalCommand(state, command);
  if (!result.ok) return result;
  const campaign = evaluateCampaign(result.value, true);
  if (!campaign.ok) return { ok: false, error: campaign.error };
  const valid = validateState(campaign.value);
  return valid.ok ? campaign : { ok: false, error: valid.error };
}

function isLoanCommand(command: Command): command is LoanCommand {
  return command.type === "takeLoan" || command.type === "payLoanArrears";
}

function isManagementCommand(command: Command): command is ManagementCommand {
  return (
    command.type === "configureBusinessManagement" ||
    command.type === "resolveManagementException"
  );
}

function isWorkforceCommand(command: Command): command is WorkforceCommand {
  return [
    "recruitEmployee",
    "assignEmployee",
    "dismissEmployee",
    "payPayrollArrears",
    "maintainVehicle",
    "startSupplyRun",
    "cancelSupplyRun",
  ].includes(command.type);
}

export function advance(
  state: GameState,
  targetMinute: number,
  options: { offline?: boolean } = {},
): Result<GameState> {
  const current = validateState(state);
  if (!current.ok) return current;
  const result = advanceTime(state, targetMinute, options);
  if (!result.ok) return result;
  const campaign = evaluateCampaign(result.value, true);
  if (!campaign.ok) return { ok: false, error: campaign.error };
  const valid = validateState(campaign.value);
  return valid.ok ? campaign : { ok: false, error: valid.error };
}

function isEventCommand(command: Command): command is EventCommand {
  return (
    command.type === "resolveEvent" || command.type === "resolveInvestigation"
  );
}

function isOrganizationCommand(
  command: Command,
): command is OrganizationCommand {
  return [
    "joinOrganization",
    "leaveOrganization",
    "foundOrganization",
    "recruitOrganizationMember",
    "assignOrganizationMember",
    "promoteOrganizationMember",
    "promotePlayerMembership",
    "transferOrganizationFunds",
  ].includes(command.type);
}

export function canonicalState(state: GameState): string {
  return JSON.stringify(state);
}

function isPropertyCommand(command: Command): command is PropertyCommand {
  return (
    command.type === "buyProperty" ||
    command.type === "sellProperty" ||
    command.type === "leaseProperty" ||
    command.type === "payPropertyArrears"
  );
}

function isDevelopmentCommand(command: Command): command is DevelopmentCommand {
  return command.type === "developProperty";
}

function isBusinessCommand(command: Command): command is BusinessCommand {
  return [
    "establishBusiness",
    "purchaseBusinessSupply",
    "fundBusiness",
    "setBusinessPrice",
    "setBusinessOpen",
    "setBusinessStaffing",
    "upgradeBusiness",
    "closeBusiness",
    "payBusinessArrears",
    "sellBusiness",
  ].includes(command.type);
}
