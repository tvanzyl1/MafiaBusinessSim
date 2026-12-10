import { BUSINESS_DEFINITIONS } from "../content/business";
import {
  MANAGEMENT_DEFAULT_DAILY_BUDGET_CENTS,
  MANAGEMENT_DEFAULT_REORDER_THRESHOLD_UNITS,
  MANAGEMENT_DEFAULT_REORDER_TARGET_UNITS,
  MANAGEMENT_DEFAULT_REPAIR_THRESHOLD,
  MANAGEMENT_DEFAULT_PRICE_BAND_BPS,
} from "../content/management";
import {
  BUSINESS_STORAGE_CAPACITY_UNITS,
  EMPLOYEE_DEFINITIONS,
} from "../content/workforce";
import type { ManagementCommand } from "../engine";
import type { SaveEnvelope } from "../persistence/save";

export type ManagementAction = ManagementCommand extends infer Command
  ? Command extends { requestId: string }
    ? Omit<Command, "requestId">
    : never
  : never;

export function ManagementApp({
  envelope,
  onCommand,
  disabled = false,
}: {
  envelope: SaveEnvelope;
  onCommand: (command: ManagementAction) => void;
  disabled?: boolean;
}) {
  const [managerSelections, setManagerSelections] = useState<
    Record<string, string>
  >({});
  const state = envelope.gameState;
  const businesses = state.businessState.businesses.filter(
    (business) =>
      business.status === "active" && business.ownerId === state.playerId,
  );
  const openExceptions = state.managementState.exceptions.filter(
    (exception) => exception.status === "open",
  );
  const divisions = ["retail", "service"] as const;
  return (
    <section className="page-content" aria-labelledby="management-heading">
      <p className="eyebrow">VICE-NET / EXECUTIVE OFFICE</p>
      <h1 id="management-heading">Management by exception</h1>
      <p className="intro">
        Appoint an assigned supervisor or manager to automate bounded supply,
        maintenance, staffing and price policies. Owners can pause any policy.
      </p>
      <div className="management-summary" aria-label="Management summary">
        <div className="panel">
          <span>ACTIVE BUSINESSES</span>
          <strong>{businesses.length}</strong>
        </div>
        <div className="panel">
          <span>RUNNING POLICIES</span>
          <strong>
            {
              state.managementState.policies.filter((policy) => policy.enabled)
                .length
            }
          </strong>
        </div>
        <div className="panel">
          <span>OPEN EXCEPTIONS</span>
          <strong>{openExceptions.length}</strong>
        </div>
      </div>
      {openExceptions.length > 0 && (
        <section
          className="panel management-exceptions"
          aria-labelledby="management-exceptions-heading"
        >
          <h2 id="management-exceptions-heading">Needs owner attention</h2>
          {openExceptions.map((exception) => (
            <article
              className="management-exception"
              key={exception.exceptionId}
            >
              <div>
                <strong>
                  {businessName(
                    state.businessState.businesses,
                    exception.businessId,
                  )}
                </strong>
                <p>{exception.reason}</p>
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() =>
                  onCommand({
                    type: "resolveManagementException",
                    exceptionId: exception.exceptionId,
                  })
                }
              >
                Mark reviewed
              </button>
            </article>
          ))}
        </section>
      )}
      {businesses.length === 0 ? (
        <div className="panel">
          <h2>No businesses to manage</h2>
          <p>
            Open or acquire a business before assigning management policies.
          </p>
        </div>
      ) : (
        divisions.map((division) => {
          const rows = businesses.filter(
            (business) =>
              BUSINESS_DEFINITIONS.find(
                (definition) => definition.id === business.definitionId,
              )?.category === division,
          );
          if (rows.length === 0) return null;
          return (
            <section
              className="management-division"
              key={division}
              aria-labelledby={`management-${division}`}
            >
              <h2 id={`management-${division}`}>
                {division === "retail"
                  ? "Retail division"
                  : "Services division"}
              </h2>
              <div className="management-business-grid">
                {rows.map((business) => {
                  const definition = BUSINESS_DEFINITIONS.find(
                    (entry) => entry.id === business.definitionId,
                  )!;
                  const policy = state.managementState.policies.find(
                    (entry) => entry.businessId === business.businessId,
                  );
                  const assignedManagers =
                    state.workforceState.employees.filter(
                      (employee) =>
                        employee.status === "active" &&
                        employee.assignedBusinessId === business.businessId &&
                        [
                          "supervisor",
                          "business_manager",
                          "division_manager",
                        ].includes(employee.role),
                    );
                  const policyManager = assignedManagers.find(
                    (employee) =>
                      employee.employeeId === policy?.managerEmployeeId,
                  );
                  const selectedManagerId =
                    managerSelections[business.businessId];
                  const managerId =
                    (selectedManagerId &&
                    assignedManagers.some(
                      (employee) => employee.employeeId === selectedManagerId,
                    )
                      ? selectedManagerId
                      : undefined) ??
                    policyManager?.employeeId ??
                    assignedManagers[0]?.employeeId;
                  const cash =
                    state.accounts[
                      `account.business.${business.businessId}.cash`
                    ]?.balanceCents ?? 0;
                  const usage =
                    state.managementState.budgetUsage.find(
                      (entry) =>
                        entry.businessId === business.businessId &&
                        entry.dayStartMinute ===
                          Math.floor(state.clockMinute / 1_440) * 1_440,
                    )?.spentCents ?? 0;
                  return (
                    <article
                      className="panel management-business"
                      key={business.businessId}
                    >
                      <p className="eyebrow">
                        {definition.category.toUpperCase()} / {definition.name}
                      </p>
                      <h3>{business.name}</h3>
                      <dl>
                        <div>
                          <dt>Equipment</dt>
                          <dd>{business.equipmentCondition}% condition</dd>
                        </div>
                        <div>
                          <dt>Inventory</dt>
                          <dd>
                            {business.stockUnits} units ·{" "}
                            {business.inboundUnits} incoming
                          </dd>
                        </div>
                        <div>
                          <dt>Business cash</dt>
                          <dd>{formatMoney(cash)}</dd>
                        </div>
                        <div>
                          <dt>Today's manager budget</dt>
                          <dd>{formatMoney(usage)} used</dd>
                        </div>
                      </dl>
                      {!policy ? (
                        <>
                          <label htmlFor={`manager-${business.businessId}`}>
                            Assigned manager
                          </label>
                          <select
                            id={`manager-${business.businessId}`}
                            disabled={disabled || assignedManagers.length < 1}
                            value={managerId ?? ""}
                            onChange={(event) =>
                              setManagerSelections((selections) => ({
                                ...selections,
                                [business.businessId]: event.target.value,
                              }))
                            }
                          >
                            {assignedManagers.map((employee) => (
                              <option
                                key={employee.employeeId}
                                value={employee.employeeId}
                              >
                                {EMPLOYEE_DEFINITIONS.find(
                                  (entry) => entry.id === employee.definitionId,
                                )?.name ?? employee.employeeId}{" "}
                                · {employee.role.replaceAll("_", " ")}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={disabled || !managerId}
                            onClick={() =>
                              managerId &&
                              onCommand(
                                defaultPolicy(
                                  business.businessId,
                                  managerId,
                                  definition.pricePerCustomerCents,
                                  BUSINESS_STORAGE_CAPACITY_UNITS[
                                    business.definitionId
                                  ] ?? 1,
                                ),
                              )
                            }
                          >
                            Enable manager policy
                          </button>
                          {assignedManagers.length === 0 && (
                            <p className="muted">
                              Hire and assign a manager in Personnel first.
                            </p>
                          )}
                        </>
                      ) : (
                        <>
                          {assignedManagers.length > 0 && (
                            <>
                              <label htmlFor={`manager-${business.businessId}`}>
                                Assigned manager
                              </label>
                              <select
                                id={`manager-${business.businessId}`}
                                disabled={disabled}
                                value={managerId ?? ""}
                                onChange={(event) =>
                                  setManagerSelections((selections) => ({
                                    ...selections,
                                    [business.businessId]: event.target.value,
                                  }))
                                }
                              >
                                {assignedManagers.map((employee) => (
                                  <option
                                    key={employee.employeeId}
                                    value={employee.employeeId}
                                  >
                                    {EMPLOYEE_DEFINITIONS.find(
                                      (entry) =>
                                        entry.id === employee.definitionId,
                                    )?.name ?? employee.employeeId}{" "}
                                    · {employee.role.replaceAll("_", " ")}
                                  </option>
                                ))}
                              </select>
                              {managerId !== policy.managerEmployeeId && (
                                <button
                                  type="button"
                                  disabled={disabled}
                                  onClick={() =>
                                    managerId &&
                                    onCommand({
                                      ...policy,
                                      type: "configureBusinessManagement",
                                      managerEmployeeId: managerId,
                                      enabled: true,
                                    })
                                  }
                                >
                                  Appoint replacement manager
                                </button>
                              )}
                            </>
                          )}
                          <p className="manager-policy-status" role="status">
                            {!policyManager
                              ? "Assigned manager unavailable · policy paused for owner review"
                              : policy.enabled
                                ? "Automation active"
                                : "Owner override · paused"}
                          </p>
                          <label className="management-policy-option">
                            <input
                              type="checkbox"
                              checked={policy.autoReplaceWorker}
                              disabled={disabled || !policyManager}
                              onChange={(event) =>
                                managerId &&
                                onCommand({
                                  ...policy,
                                  type: "configureBusinessManagement",
                                  managerEmployeeId: managerId,
                                  autoReplaceWorker:
                                    event.currentTarget.checked,
                                })
                              }
                            />
                            Replace vacant worker automatically
                          </label>
                          {!policyManager && assignedManagers.length === 0 && (
                            <p className="muted">
                              Hire and assign a supervisor or manager in
                              Personnel, then appoint them here to resume this
                              policy.
                            </p>
                          )}
                          <p className="muted">
                            Reorder ≤ {policy.reorderThresholdUnits} units ·
                            repair at {policy.repairConditionThreshold}% · price
                            range {formatMoney(policy.minimumPriceCents)}–
                            {formatMoney(policy.maximumPriceCents)} ·{" "}
                            {formatMoney(policy.dailyBudgetCents)}/day
                          </p>
                          <button
                            type="button"
                            disabled={disabled || !managerId}
                            onClick={() =>
                              managerId &&
                              onCommand({
                                ...policy,
                                type: "configureBusinessManagement",
                                managerEmployeeId: managerId,
                                enabled: !policy.enabled,
                              })
                            }
                          >
                            {policy.enabled
                              ? "Owner override: pause"
                              : "Resume manager policy"}
                          </button>
                        </>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })
      )}
    </section>
  );
}

function defaultPolicy(
  businessId: string,
  managerEmployeeId: string,
  basePrice: number,
  capacity: number,
): ManagementAction {
  return {
    type: "configureBusinessManagement",
    businessId,
    managerEmployeeId,
    enabled: true,
    autoReorder: true,
    autoRepair: true,
    autoReplaceWorker: true,
    autoPrice: true,
    reorderThresholdUnits: Math.min(
      MANAGEMENT_DEFAULT_REORDER_THRESHOLD_UNITS,
      capacity - 1,
    ),
    reorderTargetUnits: Math.min(
      MANAGEMENT_DEFAULT_REORDER_TARGET_UNITS,
      capacity,
    ),
    repairConditionThreshold: MANAGEMENT_DEFAULT_REPAIR_THRESHOLD,
    minimumPriceCents: Math.max(
      1,
      Math.floor(
        (basePrice * (10_000 - MANAGEMENT_DEFAULT_PRICE_BAND_BPS)) / 10_000,
      ),
    ),
    maximumPriceCents: Math.ceil(
      (basePrice * (10_000 + MANAGEMENT_DEFAULT_PRICE_BAND_BPS)) / 10_000,
    ),
    dailyBudgetCents: MANAGEMENT_DEFAULT_DAILY_BUDGET_CENTS,
  };
}

function businessName(
  businesses: SaveEnvelope["gameState"]["businessState"]["businesses"],
  businessId: string,
): string {
  return (
    businesses.find((entry) => entry.businessId === businessId)?.name ??
    businessId
  );
}

function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}
import { useState } from "react";
