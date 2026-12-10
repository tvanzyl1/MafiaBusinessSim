import { useState } from "react";
import { BUSINESS_DEFINITIONS } from "../content/business";
import { BUSINESS_EQUIPMENT_RESIDUAL_BPS } from "../content/business";
import {
  PROPERTY_DEFINITIONS,
  PROPERTY_TYPE_DEFINITIONS,
} from "../content/city";
import type { SaveEnvelope } from "../persistence/save";
import type { BusinessCommand } from "../engine";
import type { WorkforceCommand } from "../engine";
import { propertyDefinitionForState } from "../engine/propertyCatalog";
import { defaultBusinessName } from "../engine/businessNames";
import { currentSupplyUnitPriceCents } from "../engine/marketPricing";
import {
  BUSINESS_STORAGE_CAPACITY_UNITS,
  PARTIAL_DELIVERY_BPS,
} from "../content/workforce";

type BusinessAction = BusinessCommand extends infer Command
  ? Command extends { requestId: string }
    ? Omit<Command, "requestId">
    : never
  : never;
type WorkforceAction = WorkforceCommand extends infer Command
  ? Command extends { requestId: string }
    ? Omit<Command, "requestId">
    : never
  : never;

export function Businesses({
  envelope,
  loading,
  onCommand,
}: {
  envelope: SaveEnvelope;
  loading: boolean;
  onCommand: (command: BusinessAction | WorkforceAction) => void;
}) {
  const state = envelope.gameState;
  const [propertyId, setPropertyId] = useState("");
  const [definitionId, setDefinitionId] = useState(BUSINESS_DEFINITIONS[0]!.id);
  const [newBusinessName, setNewBusinessName] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const allBusinesses = state.businessState.businesses;
  const businesses = allBusinesses.filter(
    (business) => business.ownerId === state.playerId,
  );
  const occupiedPropertyIds = new Set(
    allBusinesses
      .filter((business) => business.status === "active")
      .map((business) => business.propertyId),
  );
  const eligibleProperties = PROPERTY_DEFINITIONS.filter((definition) => {
    const property = state.realEstate.properties.find(
      (entry) => entry.propertyId === definition.id,
    );
    const lease = state.realEstate.leases.find(
      (entry) =>
        entry.propertyId === definition.id && entry.status === "active",
    );
    return (
      !occupiedPropertyIds.has(definition.id) &&
      (property?.ownerId === state.playerId ||
        lease?.tenantId === state.playerId) &&
      definition.initiallyForSale !== false
    );
  });
  const selectedProperty =
    eligibleProperties.find((property) => property.id === propertyId) ??
    eligibleProperties[0];
  const selectedPropertyDefinition = selectedProperty
    ? propertyDefinitionForState(state, selectedProperty.id)
    : undefined;
  const compatibleDefinitions = selectedPropertyDefinition
    ? BUSINESS_DEFINITIONS.filter((definition) =>
        definition.requiredPropertyTypeIds.includes(
          selectedPropertyDefinition.propertyTypeId,
        ),
      )
    : [];
  const selectedPropertyState = selectedProperty
    ? state.realEstate.properties.find(
        (property) => property.propertyId === selectedProperty.id,
      )
    : undefined;
  const developmentProject = selectedProperty
    ? state.territoryState.developmentProjects.find(
        (project) => project.propertyId === selectedProperty.id,
      )
    : undefined;
  const selectedPropertyType = selectedPropertyDefinition
    ? PROPERTY_TYPE_DEFINITIONS.find(
        (type) => type.id === selectedPropertyDefinition.propertyTypeId,
      )
    : undefined;
  const selectedDefinition =
    compatibleDefinitions.find(
      (definition) => definition.id === definitionId,
    ) ?? compatibleDefinitions[0];
  const suggestedBusinessName =
    selectedProperty && selectedDefinition
      ? defaultBusinessName(selectedDefinition.id, selectedProperty.id)
      : "";
  const establishmentName = newBusinessName ?? suggestedBusinessName;
  const activeCount = businesses.filter(
    (business) => business.status === "active",
  ).length;
  const arrears = businesses.reduce(
    (sum, business) => sum + business.arrearsCents,
    0,
  );
  const cash = state.accounts["account.player.cash"]?.balanceCents ?? 0;

  return (
    <section className="page-content" aria-labelledby="businesses-heading">
      <p className="eyebrow">VICE-NET / BUSINESSES</p>
      <h1 id="businesses-heading">Business exchange</h1>
      <p className="intro">
        Establish a shop in a property you own or lease. Businesses trade by the
        hour against finite local demand and stock.
      </p>
      <div className="property-summary-grid">
        <BusinessStat
          label="ACTIVE BUSINESSES"
          value={String(activeCount)}
          detail="Operating register"
        />
        <BusinessStat
          label="PERSONAL CASH"
          value={money(cash)}
          detail="Available to fund a business"
        />
        <BusinessStat
          label="BUSINESS ARREARS"
          value={money(arrears)}
          detail="Unpaid operating costs"
        />
      </div>

      <section
        className="panel business-establish"
        aria-labelledby="establish-business-heading"
      >
        <h2 id="establish-business-heading">Establish a business</h2>
        {eligibleProperties.length === 0 ? (
          <p className="muted">
            Buy or lease an accessible retail or commercial property before
            fitting out a business.
          </p>
        ) : (
          <div className="business-form">
            <label htmlFor="business-property">Owned or leased property</label>
            <select
              id="business-property"
              value={selectedProperty?.id ?? ""}
              onChange={(event) => {
                setPropertyId(event.target.value);
                setNewBusinessName(null);
                const nextProperty = eligibleProperties.find(
                  (property) => property.id === event.target.value,
                );
                const nextPropertyDefinition = nextProperty
                  ? propertyDefinitionForState(state, nextProperty.id)
                  : undefined;
                const nextDefinition = BUSINESS_DEFINITIONS.find((definition) =>
                  definition.requiredPropertyTypeIds.includes(
                    nextPropertyDefinition?.propertyTypeId ?? "",
                  ),
                );
                if (nextDefinition) setDefinitionId(nextDefinition.id);
              }}
            >
              {eligibleProperties.map((property) => (
                <option key={property.id} value={property.id}>
                  {property.name}
                </option>
              ))}
            </select>
            {compatibleDefinitions.length > 0 ? (
              <>
                <label htmlFor="business-type">Business type</label>
                <select
                  id="business-type"
                  value={selectedDefinition?.id ?? ""}
                  onChange={(event) => {
                    setDefinitionId(event.target.value);
                    setNewBusinessName(null);
                  }}
                >
                  {compatibleDefinitions.map((definition) => (
                    <option key={definition.id} value={definition.id}>
                      {definition.name} · fit-out{" "}
                      {money(definition.fitOutCostCents)}
                    </option>
                  ))}
                </select>
                <label htmlFor="new-business-name">Trading name</label>
                <input
                  id="new-business-name"
                  maxLength={40}
                  value={establishmentName}
                  onChange={(event) => setNewBusinessName(event.target.value)}
                />
                <button
                  type="button"
                  disabled={
                    loading ||
                    !selectedDefinition ||
                    cash < selectedDefinition.fitOutCostCents
                  }
                  onClick={() => {
                    onCommand({
                      type: "establishBusiness",
                      propertyId: selectedProperty!.id,
                      definitionId: selectedDefinition!.id,
                      name: establishmentName,
                    });
                    setNewBusinessName(null);
                  }}
                >
                  Establish business
                </button>
              </>
            ) : (
              <p className="notice summary" role="status">
                {businessEligibilityMessage({
                  propertyTypeId: selectedPropertyDefinition?.propertyTypeId,
                  propertyTypeName: selectedPropertyType?.name,
                  developedTypeId: selectedPropertyState?.developedTypeId,
                  developmentDueMinute: developmentProject?.dueMinute,
                })}
              </p>
            )}
          </div>
        )}
      </section>

      <div className="business-list">
        {businesses.map((business) => {
          const definition = BUSINESS_DEFINITIONS.find(
            (entry) => entry.id === business.definitionId,
          )!;
          const supplyUnitPriceCents = currentSupplyUnitPriceCents(
            state,
            definition,
          );
          const property = PROPERTY_DEFINITIONS.find(
            (entry) => entry.id === business.propertyId,
          )!;
          const businessCash =
            state.accounts[`account.business.${business.businessId}.cash`]
              ?.balanceCents ?? 0;
          const openHour = String(definition.openingHour).padStart(2, "0");
          const closeHour = String(definition.closingHour).padStart(2, "0");
          const priceValue =
            values[`price:${business.businessId}`] ??
            (business.pricePerCustomerCents / 100).toFixed(2);
          const fundingValue = values[`fund:${business.businessId}`] ?? "25";
          const withdrawalValue =
            values[`withdraw:${business.businessId}`] ?? "25";
          return (
            <article className="panel business-card" key={business.businessId}>
              <header className="business-card-heading">
                <div>
                  <p className="eyebrow">
                    {business.status.toUpperCase()} · {property.name}
                  </p>
                  <h2>{business.name}</h2>
                  <p className="muted">{definition.name}</p>
                </div>
                <span className="status-chip">
                  {business.isOpen ? "OPEN" : "CLOSED"}
                </span>
              </header>
              <dl className="property-facts">
                <div>
                  <dt>Trading hours</dt>
                  <dd>
                    {openHour}:00–{closeHour}:00
                  </dd>
                </div>
                <div>
                  <dt>Stock</dt>
                  <dd>
                    {business.stockUnits} · {business.inboundUnits} inbound{" "}
                    {definition.resourceName.toLowerCase()}
                  </dd>
                </div>
                <div>
                  <dt>Business cash</dt>
                  <dd>{money(businessCash)}</dd>
                </div>
                <div>
                  <dt>Sales</dt>
                  <dd>
                    {money(business.revenueCents)} · {business.customersServed}{" "}
                    customers
                  </dd>
                </div>
                <div>
                  <dt>Cost of goods</dt>
                  <dd>{money(business.costOfGoodsCents)}</dd>
                </div>
                <div>
                  <dt>Operating costs</dt>
                  <dd>{money(business.operatingCostCents)}</dd>
                </div>
                <div>
                  <dt>Operating profit</dt>
                  <dd>
                    {money(
                      business.revenueCents -
                        business.costOfGoodsCents -
                        business.operatingCostCents,
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Operating arrears</dt>
                  <dd>{money(business.arrearsCents)}</dd>
                </div>
              </dl>
              {business.status === "active" ? (
                <>
                  <div className="business-form business-name-control">
                    <label htmlFor={`business-name-${business.businessId}`}>
                      Trading name
                    </label>
                    <input
                      id={`business-name-${business.businessId}`}
                      maxLength={40}
                      value={
                        values[`name:${business.businessId}`] ?? business.name
                      }
                      onChange={(event) =>
                        setValues({
                          ...values,
                          [`name:${business.businessId}`]: event.target.value,
                        })
                      }
                    />
                    <button
                      type="button"
                      disabled={
                        loading ||
                        !values[`name:${business.businessId}`]?.trim() ||
                        values[`name:${business.businessId}`]?.trim() ===
                          business.name
                      }
                      onClick={() =>
                        onCommand({
                          type: "renameBusiness",
                          businessId: business.businessId,
                          name: values[`name:${business.businessId}`]!.trim(),
                        })
                      }
                    >
                      Save name
                    </button>
                  </div>
                  <div className="business-controls">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() =>
                        onCommand({
                          type: "setBusinessOpen",
                          businessId: business.businessId,
                          isOpen: !business.isOpen,
                        })
                      }
                    >
                      {business.isOpen
                        ? "Close for trading"
                        : "Open for trading"}
                    </button>
                    <button
                      type="button"
                      disabled={loading || business.staffingUnits === 0}
                      onClick={() =>
                        onCommand({
                          type: "setBusinessStaffing",
                          businessId: business.businessId,
                          staffingUnits: business.staffingUnits === 1 ? 0 : 1,
                        })
                      }
                    >
                      {business.staffingUnits === 1
                        ? "Pause owner staffing"
                        : "Owner staff business"}
                    </button>
                    <button
                      type="button"
                      disabled={
                        loading ||
                        businessCash <
                          definition.supplyOrderUnits * supplyUnitPriceCents
                      }
                      onClick={() =>
                        onCommand({
                          type: "purchaseBusinessSupply",
                          businessId: business.businessId,
                          units: definition.supplyOrderUnits,
                        })
                      }
                    >
                      Buy {definition.supplyOrderUnits} supply units ·{" "}
                      {money(
                        definition.supplyOrderUnits * supplyUnitPriceCents,
                      )}
                    </button>
                  </div>
                  <SupplyControls
                    envelope={envelope}
                    businessId={business.businessId}
                    loading={loading}
                    onCommand={onCommand}
                  />
                  <div className="business-form business-finance-controls">
                    <label htmlFor={`fund-${business.businessId}`}>
                      Fund from personal cash (USD)
                    </label>
                    <input
                      id={`fund-${business.businessId}`}
                      inputMode="decimal"
                      value={fundingValue}
                      onChange={(event) =>
                        setValues({
                          ...values,
                          [`fund:${business.businessId}`]: event.target.value,
                        })
                      }
                    />
                    <button
                      type="button"
                      disabled={
                        loading ||
                        moneyToCents(fundingValue) === null ||
                        cash < (moneyToCents(fundingValue) ?? 0)
                      }
                      onClick={() => {
                        const amountCents = moneyToCents(fundingValue);
                        if (amountCents)
                          onCommand({
                            type: "fundBusiness",
                            businessId: business.businessId,
                            amountCents,
                          });
                      }}
                    >
                      Transfer funds
                    </button>
                    <label htmlFor={`withdraw-${business.businessId}`}>
                      Withdraw to personal cash (USD) · available{" "}
                      {money(businessCash)}
                    </label>
                    <input
                      id={`withdraw-${business.businessId}`}
                      inputMode="decimal"
                      value={withdrawalValue}
                      onChange={(event) =>
                        setValues({
                          ...values,
                          [`withdraw:${business.businessId}`]:
                            event.target.value,
                        })
                      }
                    />
                    <button
                      type="button"
                      disabled={
                        loading ||
                        moneyToCents(withdrawalValue) === null ||
                        businessCash < (moneyToCents(withdrawalValue) ?? 0)
                      }
                      onClick={() => {
                        const amountCents = moneyToCents(withdrawalValue);
                        if (amountCents)
                          onCommand({
                            type: "withdrawBusinessFunds",
                            businessId: business.businessId,
                            amountCents,
                          });
                      }}
                    >
                      Withdraw funds
                    </button>
                    <label htmlFor={`price-${business.businessId}`}>
                      Price per customer (USD)
                    </label>
                    <input
                      id={`price-${business.businessId}`}
                      inputMode="decimal"
                      value={priceValue}
                      onChange={(event) =>
                        setValues({
                          ...values,
                          [`price:${business.businessId}`]: event.target.value,
                        })
                      }
                    />
                    <button
                      type="button"
                      disabled={loading || moneyToCents(priceValue) === null}
                      onClick={() => {
                        const pricePerCustomerCents = moneyToCents(priceValue);
                        if (pricePerCustomerCents)
                          onCommand({
                            type: "setBusinessPrice",
                            businessId: business.businessId,
                            pricePerCustomerCents,
                          });
                      }}
                    >
                      Update price
                    </button>
                    <button
                      type="button"
                      disabled={
                        loading ||
                        business.upgradeLevel >= 3 ||
                        businessCash < definition.upgradeCostCents
                      }
                      onClick={() =>
                        onCommand({
                          type: "upgradeBusiness",
                          businessId: business.businessId,
                        })
                      }
                    >
                      Upgrade · {money(definition.upgradeCostCents)} · level{" "}
                      {business.upgradeLevel}/3
                    </button>
                  </div>
                  {business.arrearsCents > 0 && (
                    <button
                      type="button"
                      disabled={loading || cash < business.arrearsCents}
                      onClick={() =>
                        onCommand({
                          type: "payBusinessArrears",
                          businessId: business.businessId,
                          amountCents: business.arrearsCents,
                        })
                      }
                    >
                      Pay arrears · {money(business.arrearsCents)}
                    </button>
                  )}
                  <button
                    type="button"
                    className="danger-action"
                    disabled={loading}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Close ${business.name} permanently? Remaining stock and equipment value will be written off.`,
                        )
                      )
                        onCommand({
                          type: "closeBusiness",
                          businessId: business.businessId,
                        });
                    }}
                  >
                    Close business permanently
                  </button>
                  <button
                    type="button"
                    disabled={loading || business.arrearsCents > 0}
                    onClick={() => {
                      const book =
                        definition.fitOutCostCents +
                        business.upgradeLevel * definition.upgradeCostCents;
                      const estimate =
                        Math.floor(
                          (book * BUSINESS_EQUIPMENT_RESIDUAL_BPS) / 10_000,
                        ) + business.stockCostCents;
                      if (
                        window.confirm(
                          `Sell ${business.name} and its remaining stock for an estimated ${money(estimate)}?`,
                        )
                      )
                        onCommand({
                          type: "sellBusiness",
                          businessId: business.businessId,
                        });
                    }}
                  >
                    Sell business · estimate{" "}
                    {money(
                      Math.floor(
                        ((definition.fitOutCostCents +
                          business.upgradeLevel * definition.upgradeCostCents) *
                          BUSINESS_EQUIPMENT_RESIDUAL_BPS) /
                          10_000,
                      ) + business.stockCostCents,
                    )}
                  </button>
                </>
              ) : (
                <p className="muted">
                  {business.status === "sold" ? "Sold. " : "Closed. "}Historical
                  ledger entries remain available.
                </p>
              )}
              {business.status !== "active" && business.arrearsCents > 0 && (
                <button
                  type="button"
                  disabled={loading || cash < business.arrearsCents}
                  onClick={() =>
                    onCommand({
                      type: "payBusinessArrears",
                      businessId: business.businessId,
                      amountCents: business.arrearsCents,
                    })
                  }
                >
                  Pay arrears · {money(business.arrearsCents)}
                </button>
              )}
            </article>
          );
        })}
        {businesses.length === 0 && (
          <p className="empty-state">
            No businesses yet. Establish one in an eligible property you own or
            lease.
          </p>
        )}
      </div>
    </section>
  );
}

function SupplyControls({
  envelope,
  businessId,
  loading,
  onCommand,
}: {
  envelope: SaveEnvelope;
  businessId: string;
  loading: boolean;
  onCommand: (command: BusinessAction | WorkforceAction) => void;
}) {
  const state = envelope.gameState;
  const [units, setUnits] = useState("10");
  const business = state.businessState.businesses.find(
    (b) => b.businessId === businessId,
  )!;
  const definition = definitionForBusiness(business.definitionId);
  const unitPriceCents = definition
    ? currentSupplyUnitPriceCents(state, definition)
    : 0;
  const driver = state.workforceState.employees.find(
    (e) =>
      e.status === "active" &&
      e.role === "driver" &&
      e.assignedBusinessId === businessId &&
      e.assignedOperationId === null,
  );
  const vehicle = state.personal.vehicles.find(
    (v) =>
      v.assignedOperationId === null &&
      v.cargoCapacityUnits >= Number(units) &&
      v.condition >= 25,
  );
  const runs = state.workforceState.operations
    .filter((o) => o.businessId === businessId)
    .slice(-3)
    .reverse();
  const amount = Number(units);
  return (
    <div className="panel">
      <h3>Supply logistics</h3>
      <p className="muted">
        {business.inboundUnits} units reserved · market price{" "}
        {money(unitPriceCents)} per unit ·{" "}
        {state.workforceState.supplierStock[
          definitionForBusiness(business.definitionId)?.resourceId ?? ""
        ] ?? 0}{" "}
        supplier units remain · storage{" "}
        {business.stockUnits + business.inboundUnits}/
        {BUSINESS_STORAGE_CAPACITY_UNITS[business.definitionId] ?? 0}.
      </p>
      <label htmlFor={`run-units-${businessId}`}>Order quantity</label>
      <input
        id={`run-units-${businessId}`}
        inputMode="numeric"
        value={units}
        onChange={(e) => setUnits(e.target.value)}
      />
      <div className="business-controls">
        <button
          disabled={
            loading ||
            !Number.isSafeInteger(amount) ||
            amount < 1 ||
            !driver ||
            !vehicle
          }
          onClick={() =>
            driver &&
            vehicle &&
            onCommand({
              type: "startSupplyRun",
              businessId,
              units: amount,
              method: "own",
              driverEmployeeId: driver.employeeId,
              vehicleId: vehicle.vehicleId,
            })
          }
        >
          Own delivery · driver and vehicle required
        </button>
        <button
          disabled={loading || !Number.isSafeInteger(amount) || amount < 1}
          onClick={() =>
            onCommand({
              type: "startSupplyRun",
              businessId,
              units: amount,
              method: "external",
            })
          }
        >
          Order external delivery
        </button>
      </div>
      {runs.map((run) => (
        <p key={run.operationId}>
          {run.units} units · {run.method} ·{" "}
          {run.status === "active"
            ? `due day ${Math.floor(run.dueMinute / 1440) + 1}`
            : run.status === "cancelled"
              ? "cancelled"
              : `${run.delayCount ? "delayed, " : ""}${run.plannedOutcome}`}{" "}
          ·{" "}
          {run.status === "completed"
            ? `${run.plannedOutcome === "lost" ? 0 : run.plannedOutcome === "partial" ? Math.max(1, Math.ceil((run.units * PARTIAL_DELIVERY_BPS) / 10_000)) : run.units} delivered`
            : ""}{" "}
          {run.status === "active" && (
            <button
              disabled={loading}
              onClick={() =>
                onCommand({
                  type: "cancelSupplyRun",
                  operationId: run.operationId,
                })
              }
            >
              Cancel
            </button>
          )}
        </p>
      ))}
    </div>
  );
}

function businessEligibilityMessage(input: {
  propertyTypeId: string | undefined;
  propertyTypeName: string | undefined;
  developedTypeId: string | null | undefined;
  developmentDueMinute: number | undefined;
}): string {
  if (
    input.propertyTypeId === "property-type.development-site" &&
    input.developedTypeId === null
  ) {
    if (input.developmentDueMinute !== undefined)
      return (
        "Construction is in progress. This property will become eligible " +
        "after Day " +
        (Math.floor(input.developmentDueMinute / 1_440) + 1) +
        "."
      );
    return (
      "Develop this lot in Properties first. After its 7-game-day construction " +
      "completes, it becomes commercial space and compatible business types " +
      "will appear."
    );
  }
  return (
    "No business types are currently configured for " +
    (input.propertyTypeName?.toLowerCase() ?? "this") +
    " properties."
  );
}

function definitionForBusiness(id: string) {
  return BUSINESS_DEFINITIONS.find((definition) => definition.id === id);
}

function BusinessStat({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <article className="stat-card">
      <p>{label}</p>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function money(cents: number): string {
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
}

function moneyToCents(value: string): number | null {
  if (!/^\d{1,6}(?:\.\d{0,2})?$/.test(value)) return null;
  const [dollars, cents = ""] = value.split(".");
  const amount = Number(dollars) * 100 + Number(cents.padEnd(2, "0"));
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}
