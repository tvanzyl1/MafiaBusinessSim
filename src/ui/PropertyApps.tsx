import { useState } from "react";
import {
  DISTRICT_DEFINITIONS,
  LEASE_DEPOSIT_DAYS,
  PROPERTY_DEFINITIONS,
  PROPERTY_MARKET_OWNER_ID,
  PROPERTY_TYPE_DEFINITIONS,
} from "../content/city";
import {
  DEVELOPMENT_BUILD_COST_CENTS_BY_PROPERTY,
  DISTRICT_POPULATION_CAP_UNITS,
} from "../content/territory";
import { BUSINESS_DEFINITIONS } from "../content/business";
import {
  PROPERTY_REPAIR_COST_PER_POINT_CENTS,
  PROPERTY_RENT_CLAIM_FEE_CENTS,
  RENTAL_TENANT_PROFILES,
} from "../content/propertyPortfolio";
import type { PropertyCommand } from "../engine";
import {
  currentOwnedPropertyValueCents,
  currentPropertyPriceCents,
} from "../engine/marketPricing";
import { propertyDefinitionForState } from "../engine/propertyCatalog";
import { playerLeaseAvailability } from "../engine/realEstate";
import type { SaveEnvelope } from "../persistence/save";

type PropertyAction = PropertyCommand extends infer Command
  ? Command extends { requestId: string }
    ? Omit<Command, "requestId">
    : never
  : never;

export function CityMap({
  envelope,
  selectedDistrictId,
  onSelectDistrict,
  onOpenProperties,
}: {
  envelope: SaveEnvelope;
  selectedDistrictId: string;
  onSelectDistrict: (districtId: string) => void;
  onOpenProperties: () => void;
}) {
  const [mapLayer, setMapLayer] = useState<
    "influence" | "demand" | "police" | "holdings"
  >("influence");
  const state = envelope.gameState;
  const selectedDistrict = DISTRICT_DEFINITIONS.find(
    (district) => district.id === selectedDistrictId,
  )!;
  const selectedProperties = PROPERTY_DEFINITIONS.filter(
    (property) => property.districtId === selectedDistrictId,
  );
  return (
    <section className="page-content" aria-labelledby="city-map-heading">
      <p className="eyebrow">VICE-NET / CITY MAP</p>
      <h1 id="city-map-heading">San Palmera district map</h1>
      <p className="intro">
        The city geography is fixed across profiles. Select a map layer and a
        district to inspect public territory and market information.
      </p>
      <div className="panel map-layer-control">
        <label htmlFor="city-map-layer">Map layer</label>
        <select
          id="city-map-layer"
          value={mapLayer}
          onChange={(event) =>
            setMapLayer(event.target.value as typeof mapLayer)
          }
        >
          <option value="influence">Faction influence</option>
          <option value="demand">Customer demand</option>
          <option value="police">Police pressure</option>
          <option value="holdings">Property and business holdings</option>
        </select>
      </div>
      <div className="city-map-layout">
        <div className="panel city-map-panel">
          <svg
            className="city-map-svg"
            viewBox="0 0 408 306"
            role="img"
            aria-labelledby="map-title map-description"
          >
            <title id="map-title">San Palmera district layout</title>
            <desc id="map-description">
              Twelve districts arranged in a four column by three row city grid.
              The selected {mapLayer} layer appears in each district. Use the
              accessible district directory for full values.
            </desc>
            {DISTRICT_DEFINITIONS.map((district) => {
              const x = district.column * 100 + 4;
              const y = district.row * 100 + 4;
              return (
                <g
                  key={district.id}
                  className={[
                    "map-district",
                    district.initiallyAccessible ? "accessible" : "locked",
                    district.id === selectedDistrictId ? "selected" : "",
                  ].join(" ")}
                >
                  <rect x={x} y={y} width="96" height="90" rx="5" />
                  <text x={x + 48} y={y + 52} textAnchor="middle">
                    {district.name}
                  </text>
                  <text
                    className="map-district-value"
                    x={x + 48}
                    y={y + 72}
                    textAnchor="middle"
                  >
                    {districtLayerShortLabel(state, district.id, mapLayer)}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="map-legend">
            <span>{mapLayerLabel(mapLayer)}</span>
            <span>Solid outline · accessible</span>
            <span>Dashed outline · locked</span>
          </p>
        </div>
        <div className="panel district-picker-panel">
          <h2>District directory</h2>
          <div className="district-picker" aria-label="Select a district">
            {DISTRICT_DEFINITIONS.map((district) => {
              const parcelCount = PROPERTY_DEFINITIONS.filter(
                (property) => property.districtId === district.id,
              ).length;
              return (
                <button
                  type="button"
                  key={district.id}
                  className="district-option"
                  aria-pressed={district.id === selectedDistrictId}
                  onClick={() => onSelectDistrict(district.id)}
                >
                  <span>{district.name}</span>
                  <small>
                    {district.initiallyAccessible ? "Accessible" : "Locked"} ·{" "}
                    {parcelCount} parcels
                  </small>
                  <small>
                    {districtLayerSummary(state, district.id, mapLayer)}
                  </small>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="panel selected-district-panel" aria-live="polite">
        <p className="eyebrow">
          {selectedDistrict.initiallyAccessible
            ? "ACCESSIBLE DISTRICT"
            : "DISTRICT LOCKED"}
        </p>
        <h2>{selectedDistrict.name}</h2>
        <p>
          {selectedProperties.length} named properties in this district.
          {state.realEstate.properties.filter((property) =>
            selectedProperties.some(
              (definition) => definition.id === property.propertyId,
            ),
          ).length > 0
            ? " Property records are available."
            : ""}
        </p>
        <p className="map-layer-summary">
          {districtLayerSummary(state, selectedDistrictId, mapLayer)}
        </p>
        <p className="muted">
          Population proxy:{" "}
          {state.territoryState.districtPopulationUnits[
            selectedDistrictId
          ]?.toLocaleString() ?? 0}{" "}
          / {DISTRICT_POPULATION_CAP_UNITS.toLocaleString()} units.
        </p>
        {!selectedDistrict.initiallyAccessible && (
          <p className="muted">{selectedDistrict.lockedReason}</p>
        )}
        <button type="button" onClick={onOpenProperties}>
          View district properties
        </button>
      </div>
    </section>
  );
}

export function Properties({
  envelope,
  selectedDistrictId,
  onSelectDistrict,
  loading,
  onCommand,
  onDevelop,
}: {
  envelope: SaveEnvelope;
  selectedDistrictId: string;
  onSelectDistrict: (districtId: string) => void;
  loading: boolean;
  onCommand: (command: PropertyAction) => void;
  onDevelop: (propertyId: string) => void;
}) {
  const [tenantChoices, setTenantChoices] = useState<Record<string, string>>(
    {},
  );
  const state = envelope.gameState;
  const selectedDistrict = DISTRICT_DEFINITIONS.find(
    (district) => district.id === selectedDistrictId,
  )!;
  const cash = state.accounts["account.player.cash"]?.balanceCents ?? 0;
  const propertyArrears = state.realEstate.arrearsCents;
  const repaymentCents = Math.min(cash, propertyArrears);
  const propertyDefinitions = PROPERTY_DEFINITIONS.filter(
    (property) => property.districtId === selectedDistrictId,
  );
  const ownedCount = state.realEstate.properties.filter(
    (property) => property.ownerId === state.playerId,
  ).length;
  const activeLeases = state.realEstate.leases.filter(
    (lease) => lease.status === "active",
  );

  return (
    <section className="page-content" aria-labelledby="properties-heading">
      <p className="eyebrow">VICE-NET / PROPERTIES</p>
      <h1 id="properties-heading">Property exchange</h1>
      <p className="intro">
        Buildings have one owner and one occupancy unit. An active tenant stays
        in place when ownership changes.
      </p>
      <div className="property-summary-grid">
        <PropertyStat
          label="OWNED PROPERTIES"
          value={String(ownedCount)}
          detail="Asset register"
        />
        <PropertyStat
          label="ACTIVE LEASES"
          value={String(activeLeases.length)}
          detail="Tenant or landlord"
        />
        <PropertyStat
          label="RENT ARREARS"
          value={formatMoney(propertyArrears)}
          detail="USD · due balance"
        />
      </div>
      <div className="panel property-toolbar">
        <label htmlFor="property-district">Browse district</label>
        <select
          id="property-district"
          value={selectedDistrictId}
          onChange={(event) => onSelectDistrict(event.target.value)}
        >
          {DISTRICT_DEFINITIONS.map((district) => (
            <option key={district.id} value={district.id}>
              {district.name}
              {district.initiallyAccessible ? "" : " · Locked"}
            </option>
          ))}
        </select>
        <p className="muted">
          {selectedDistrict.initiallyAccessible
            ? "This district is open for property transactions."
            : selectedDistrict.lockedReason}
        </p>
      </div>
      <div className="property-list">
        {propertyDefinitions.map((definition) => {
          const property = state.realEstate.properties.find(
            (entry) => entry.propertyId === definition.id,
          )!;
          const currentDefinition = propertyDefinitionForState(
            state,
            definition.id,
          )!;
          const type = PROPERTY_TYPE_DEFINITIONS.find(
            (entry) => entry.id === currentDefinition.propertyTypeId,
          )!;
          const developmentProject =
            state.territoryState.developmentProjects.find(
              (entry) => entry.propertyId === definition.id,
            );
          const buildCostCents =
            DEVELOPMENT_BUILD_COST_CENTS_BY_PROPERTY[definition.id];
          const isDevelopmentSite =
            buildCostCents !== undefined && property.developedTypeId === null;
          const lease = state.realEstate.leases.find(
            (entry) =>
              entry.propertyId === definition.id && entry.status === "active",
          );
          const activeBusiness = state.businessState.businesses.find(
            (entry) =>
              entry.propertyId === definition.id && entry.status === "active",
          );
          const activeBusinessDefinition = BUSINESS_DEFINITIONS.find(
            (entry) => entry.id === activeBusiness?.definitionId,
          );
          const isOwner = property.ownerId === state.playerId;
          const isResidential =
            currentDefinition.propertyTypeId === "property-type.residential";
          const propertyClaims = state.realEstate.rentClaims.filter((claim) =>
            state.realEstate.leases.some(
              (entry) =>
                entry.leaseId === claim.leaseId &&
                entry.propertyId === definition.id,
            ),
          );
          const landlordLease = [...state.realEstate.leases]
            .reverse()
            .find(
              (entry) =>
                entry.propertyId === definition.id &&
                entry.landlordId === state.playerId &&
                entry.arrearsCents > 0,
            );
          const openClaimForLease = landlordLease
            ? propertyClaims.find(
                (claim) =>
                  claim.leaseId === landlordLease.leaseId &&
                  claim.status === "open",
              )
            : undefined;
          const propertyMarketValueCents = isOwner
            ? currentOwnedPropertyValueCents(state, property)
            : 0;
          const propertySaleEstimateCents = Math.floor(
            (propertyMarketValueCents * 8_500) / 10_000,
          );
          const ownerOrganization = state.organizationState.organizations.find(
            (organization) => organization.organizationId === property.ownerId,
          );
          const isRivalFactionOwner = ownerOrganization?.kind === "faction";
          const leaseAvailability = playerLeaseAvailability(
            state,
            definition.id,
          );
          const isAccessible = selectedDistrict.initiallyAccessible;
          const purchasePriceCents = currentPropertyPriceCents(
            state,
            definition,
          );
          const depositCents = definition.dailyRentCents * LEASE_DEPOSIT_DAYS;
          const ownerName = propertyOwnerName(
            state,
            definition.initialOwnerId,
            definition.initialOwnerName,
            property.ownerId,
            state.playerId,
          );
          return (
            <article className="panel property-card" key={definition.id}>
              <div className="property-card-heading">
                <div>
                  <p className="eyebrow">{type.name.toUpperCase()}</p>
                  <h2>{definition.name}</h2>
                </div>
                <span
                  className={
                    isAccessible ? "status-chip" : "status-chip locked-chip"
                  }
                >
                  {isAccessible ? "OPEN DISTRICT" : "LOCKED DISTRICT"}
                </span>
              </div>
              <p>{type.description}</p>
              <dl className="property-facts">
                <div>
                  <dt>Parcel</dt>
                  <dd>{definition.parcelId}</dd>
                </div>
                <div>
                  <dt>Current owner</dt>
                  <dd>{ownerName}</dd>
                </div>
                <div>
                  <dt>Purchase price</dt>
                  <dd>{formatMoney(purchasePriceCents)}</dd>
                </div>
                <div>
                  <dt>Daily rent</dt>
                  <dd>{formatMoney(definition.dailyRentCents)}</dd>
                </div>
                {isOwner && (
                  <>
                    <div>
                      <dt>Estimated market value</dt>
                      <dd>{formatMoney(propertyMarketValueCents)}</dd>
                    </div>
                    <div>
                      <dt>Book value</dt>
                      <dd>{formatMoney(property.bookValueCents)}</dd>
                    </div>
                    <div>
                      <dt>Condition</dt>
                      <dd>
                        {property.condition}%
                        {property.condition < 100 && (
                          <span className="property-condition-warning">
                            {" "}
                            · maintenance needed
                          </span>
                        )}
                      </dd>
                    </div>
                  </>
                )}
              </dl>
              {lease && (
                <div className="property-occupancy" role="status">
                  <strong>Occupied by {lease.tenantName}</strong>
                  <span>Lease ends Day {dayNumber(lease.endsAtMinute)}</span>
                  <small>
                    Sale transfers the landlord; the tenant contract continues.
                  </small>
                </div>
              )}
              {activeBusiness && (
                <div className="property-occupancy" role="status">
                  <strong>
                    Occupied by{" "}
                    {activeBusinessDefinition?.name ?? "an active business"}
                  </strong>
                  <span>Business premises</span>
                </div>
              )}
              {isDevelopmentSite && (
                <p className="notice summary">
                  Predefined vacant parcel · development cost{" "}
                  {formatMoney(buildCostCents)} · construction takes 7 game
                  days.
                </p>
              )}
              {developmentProject?.status === "building" && (
                <p className="notice warning" role="status">
                  Construction in progress · completion Day{" "}
                  {dayNumber(developmentProject.dueMinute)}. Funds are reserved.
                </p>
              )}
              {developmentProject?.status === "completed" && (
                <p className="notice summary" role="status">
                  Commercial development complete. This property can now host
                  eligible businesses.
                </p>
              )}
              {!isAccessible && (
                <p className="notice warning">
                  {selectedDistrict.lockedReason}
                </p>
              )}
              {isOwner ? (
                <div className="property-actions">
                  <p className="muted">You own this property.</p>
                  {isResidential && (
                    <button
                      type="button"
                      disabled={
                        loading ||
                        state.personal.homePropertyId === definition.id
                      }
                      onClick={() =>
                        onCommand({
                          type: "occupyOwnedProperty",
                          propertyId: definition.id,
                        })
                      }
                    >
                      {state.personal.homePropertyId === definition.id
                        ? "Your current home"
                        : "Make this my home"}
                    </button>
                  )}
                  {state.personal.homePropertyId === definition.id && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => onCommand({ type: "leaveOwnedHome" })}
                    >
                      Move back to rented housing
                    </button>
                  )}
                  {property.condition < 100 && (
                    <button
                      type="button"
                      disabled={
                        loading ||
                        cash <
                          (100 - property.condition) *
                            PROPERTY_REPAIR_COST_PER_POINT_CENTS
                      }
                      onClick={() =>
                        onCommand({
                          type: "repairProperty",
                          propertyId: definition.id,
                        })
                      }
                    >
                      Repair to full ·{" "}
                      {formatMoney(
                        (100 - property.condition) *
                          PROPERTY_REPAIR_COST_PER_POINT_CENTS,
                      )}
                    </button>
                  )}
                  {!lease && !activeBusiness && !developmentProject && (
                    <div className="property-rental-controls">
                      <button
                        type="button"
                        disabled={
                          loading ||
                          state.personal.homePropertyId === definition.id
                        }
                        onClick={() =>
                          onCommand({
                            type: "listOwnedProperty",
                            propertyId: definition.id,
                            listed: !property.forLease,
                          })
                        }
                      >
                        {property.forLease
                          ? "Remove rental listing"
                          : "Offer for rent"}
                      </button>
                      {property.forLease && (
                        <>
                          <label htmlFor={`tenant-profile-${definition.id}`}>
                            Tenant applicant
                          </label>
                          <select
                            id={`tenant-profile-${definition.id}`}
                            value={
                              tenantChoices[definition.id] ??
                              RENTAL_TENANT_PROFILES[0]!.id
                            }
                            onChange={(event) =>
                              setTenantChoices((current) => ({
                                ...current,
                                [definition.id]: event.target.value,
                              }))
                            }
                          >
                            {RENTAL_TENANT_PROFILES.map((profile) => (
                              <option key={profile.id} value={profile.id}>
                                {profile.name} · {profile.description}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() =>
                              onCommand({
                                type: "leaseToTenant",
                                propertyId: definition.id,
                                tenantProfileId:
                                  tenantChoices[definition.id] ??
                                  RENTAL_TENANT_PROFILES[0]!.id,
                              })
                            }
                          >
                            Accept tenant · 14 day lease
                          </button>
                          <p className="muted">
                            Tenant pays a refundable {LEASE_DEPOSIT_DAYS}-day
                            deposit held in escrow.
                          </p>
                        </>
                      )}
                    </div>
                  )}
                  {landlordLease && (
                    <div className="property-occupancy" role="status">
                      <strong>
                        Tenant rent overdue ·{" "}
                        {formatMoney(landlordLease.arrearsCents)}
                      </strong>
                      {openClaimForLease ? (
                        <span>
                          Rent claim pending · resolves Day{" "}
                          {dayNumber(openClaimForLease.dueMinute)}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={
                            loading || cash < PROPERTY_RENT_CLAIM_FEE_CENTS
                          }
                          onClick={() =>
                            onCommand({
                              type: "filePropertyRentClaim",
                              leaseId: landlordLease.leaseId,
                            })
                          }
                        >
                          File civil rent claim ·{" "}
                          {formatMoney(PROPERTY_RENT_CLAIM_FEE_CENTS)}
                        </button>
                      )}
                    </div>
                  )}
                  {isDevelopmentSite && (
                    <button
                      type="button"
                      disabled={
                        loading ||
                        cash < buildCostCents ||
                        developmentProject !== undefined
                      }
                      onClick={() => onDevelop(definition.id)}
                    >
                      {developmentProject
                        ? "Development already started"
                        : cash < buildCostCents
                          ? `Develop · need ${formatMoney(buildCostCents - cash)} more`
                          : `Start development · ${formatMoney(buildCostCents)}`}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Sell " +
                            definition.name +
                            " for " +
                            formatMoney(propertySaleEstimateCents) +
                            "? Any active tenant will remain in place.",
                        )
                      )
                        onCommand({
                          type: "sellProperty",
                          propertyId: definition.id,
                        });
                    }}
                  >
                    Sell · estimate {formatMoney(propertySaleEstimateCents)}
                  </button>
                </div>
              ) : (
                <div className="property-actions">
                  {!property.forSale && (
                    <p className="muted" role="status">
                      {isRivalFactionOwner
                        ? "Rival faction property is not offered for player purchase."
                        : "The owner has not listed this property for sale."}
                    </p>
                  )}
                  {property.forSale && !isRivalFactionOwner && (
                    <button
                      type="button"
                      disabled={
                        loading || !isAccessible || cash < purchasePriceCents
                      }
                      onClick={() =>
                        onCommand({
                          type: "buyProperty",
                          propertyId: definition.id,
                        })
                      }
                    >
                      {cash < purchasePriceCents
                        ? "Buy · need " +
                          formatMoney(purchasePriceCents - cash) +
                          " more"
                        : "Buy · " + formatMoney(purchasePriceCents)}
                    </button>
                  )}
                  {property.forSale && isRivalFactionOwner && (
                    <p className="muted" role="status">
                      Rival faction property is not offered for player purchase.
                    </p>
                  )}
                  {(property.forLease || isRivalFactionOwner) && (
                    <button
                      type="button"
                      disabled={
                        loading ||
                        !leaseAvailability.available ||
                        cash < depositCents
                      }
                      onClick={() =>
                        onCommand({
                          type: "leaseProperty",
                          propertyId: definition.id,
                        })
                      }
                    >
                      {cash < depositCents
                        ? "Lease · deposit " + formatMoney(depositCents)
                        : "Lease · " +
                          formatMoney(depositCents) +
                          " refundable deposit"}
                    </button>
                  )}
                  {isRivalFactionOwner && !leaseAvailability.available && (
                    <p className="muted" role="status">
                      {leaseAvailability.reason}
                    </p>
                  )}
                  {!isRivalFactionOwner && !property.forLease && (
                    <p className="muted" role="status">
                      {lease
                        ? "Not available for lease while occupied by " +
                          lease.tenantName +
                          "."
                        : activeBusiness
                          ? "Not available for lease while " +
                            (activeBusinessDefinition?.name ??
                              "an active business") +
                            " operates here."
                          : "The owner has not listed this property for lease."}
                    </p>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
      {propertyDefinitions.length === 0 && (
        <p className="empty-state">
          No properties are listed in this district.
        </p>
      )}
      {propertyArrears > 0 && (
        <section
          className="panel property-arrears"
          aria-labelledby="property-arrears-heading"
        >
          <h2 id="property-arrears-heading">Property rent arrears</h2>
          <p>
            {formatMoney(propertyArrears)} remains due. Unpaid rent is recorded
            as a liability.
          </p>
          <button
            type="button"
            disabled={loading || repaymentCents <= 0}
            onClick={() =>
              onCommand({
                type: "payPropertyArrears",
                amountCents: repaymentCents,
              })
            }
          >
            {repaymentCents > 0
              ? "Pay " + formatMoney(repaymentCents)
              : "Not enough cash to pay"}
          </button>
        </section>
      )}
    </section>
  );
}

type CityMapLayer = "influence" | "demand" | "police" | "holdings";

function districtLayerShortLabel(
  state: SaveEnvelope["gameState"],
  districtId: string,
  layer: CityMapLayer,
): string {
  if (layer === "demand")
    return `${Math.round((state.rivalEconomyState.districtDemandBps[districtId] ?? 10_000) / 100)}% demand`;
  if (layer === "police")
    return `${state.eventSystem.districtHeat[districtId] ?? 0} heat`;
  if (layer === "holdings") {
    const propertyCount = state.realEstate.properties.filter((property) =>
      PROPERTY_DEFINITIONS.some(
        (definition) =>
          definition.id === property.propertyId &&
          definition.districtId === districtId &&
          property.ownerId === state.playerId,
      ),
    ).length;
    const businessCount = state.businessState.businesses.filter(
      (business) =>
        business.status === "active" &&
        PROPERTY_DEFINITIONS.some(
          (definition) =>
            definition.id === business.propertyId &&
            definition.districtId === districtId,
        ),
    ).length;
    return `${propertyCount} owned · ${businessCount} shops`;
  }
  const top = Object.entries(
    state.territoryState.districtInfluence[districtId]?.shares ?? {},
  )
    .filter(([id]) => id !== "independent")
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return top ? `${top[1]}% influence` : "Independent 100%";
}

function districtLayerSummary(
  state: SaveEnvelope["gameState"],
  districtId: string,
  layer: CityMapLayer,
): string {
  if (layer === "influence") {
    const influence = state.territoryState.districtInfluence[districtId];
    if (!influence) return "Influence data unavailable.";
    const leaders = Object.entries(influence.shares)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 2)
      .map(([id, share]) => `${territoryName(state, id)} ${share}%`)
      .join(" · ");
    return `${leaders}${influence.contested ? " · Contested" : ""}${influence.dominantOrganizationId ? ` · Dominant: ${territoryName(state, influence.dominantOrganizationId)}` : ""}`;
  }
  if (layer === "demand")
    return `Customer demand index ${Math.round((state.rivalEconomyState.districtDemandBps[districtId] ?? 10_000) / 100)}%.`;
  if (layer === "police")
    return `Abstract police pressure: ${state.eventSystem.districtHeat[districtId] ?? 0} / 100.`;
  const owned = state.realEstate.properties.filter((property) =>
    PROPERTY_DEFINITIONS.some(
      (definition) =>
        definition.id === property.propertyId &&
        definition.districtId === districtId &&
        property.ownerId === state.playerId,
    ),
  ).length;
  const businesses = state.businessState.businesses.filter(
    (business) =>
      business.status === "active" &&
      PROPERTY_DEFINITIONS.some(
        (definition) =>
          definition.id === business.propertyId &&
          definition.districtId === districtId,
      ),
  ).length;
  return `Player owned parcels: ${owned}; active businesses: ${businesses}.`;
}

function mapLayerLabel(layer: CityMapLayer): string {
  return {
    influence: "Influence percentages; contested districts are labelled",
    demand: "Demand index relative to baseline 100%",
    police: "Abstract local pressure from 0 to 100",
    holdings: "Player holdings and active businesses",
  }[layer];
}

function territoryName(state: SaveEnvelope["gameState"], id: string): string {
  return (
    state.organizationState.organizations.find(
      (organization) => organization.organizationId === id,
    )?.name ??
    state.territoryState.minorFactions.find(
      (faction) => faction.organizationId === id,
    )?.name ??
    (id === "independent" ? "Independent" : id)
  );
}

function propertyOwnerName(
  state: SaveEnvelope["gameState"],
  initialOwnerId: string,
  initialOwnerName: string,
  ownerId: string,
  playerId: string,
): string {
  if (ownerId === playerId) return "You";
  if (ownerId === PROPERTY_MARKET_OWNER_ID) return "Property Exchange";
  if (ownerId === initialOwnerId) return initialOwnerName;
  const publicOwnerName = territoryName(state, ownerId);
  return publicOwnerName === ownerId ? "Private owner" : publicOwnerName;
}

function dayNumber(gameMinute: number): number {
  return Math.floor(gameMinute / 1_440) + 1;
}

function formatMoney(cents: number): string {
  const dollars = Math.floor(cents / 100);
  const remainder = Math.abs(cents % 100)
    .toString()
    .padStart(2, "0");
  return "$" + dollars.toLocaleString("en-US") + "." + remainder;
}

function PropertyStat({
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
