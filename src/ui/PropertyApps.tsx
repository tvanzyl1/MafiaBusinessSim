import {
  DISTRICT_DEFINITIONS,
  LEASE_DEPOSIT_DAYS,
  PROPERTY_DEFINITIONS,
  PROPERTY_MARKET_OWNER_ID,
  PROPERTY_TYPE_DEFINITIONS,
} from "../content/city";
import type { PropertyCommand } from "../engine";
import { currentPropertyPriceCents } from "../engine/marketPricing";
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
        The city is fixed across profiles. Select a district from the accessible
        list to inspect its property market.
      </p>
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
              Use the district list to select a district.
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
                </g>
              );
            })}
          </svg>
          <p className="map-legend">
            <span>Accessible now</span>
            <span>Visible · locked</span>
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
}: {
  envelope: SaveEnvelope;
  selectedDistrictId: string;
  onSelectDistrict: (districtId: string) => void;
  loading: boolean;
  onCommand: (command: PropertyAction) => void;
}) {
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
          const type = PROPERTY_TYPE_DEFINITIONS.find(
            (entry) => entry.id === definition.propertyTypeId,
          )!;
          const lease = state.realEstate.leases.find(
            (entry) =>
              entry.propertyId === definition.id && entry.status === "active",
          );
          const isOwner = property.ownerId === state.playerId;
          const isAccessible = selectedDistrict.initiallyAccessible;
          const purchasePriceCents = currentPropertyPriceCents(
            state,
            definition,
          );
          const depositCents = definition.dailyRentCents * LEASE_DEPOSIT_DAYS;
          const ownerName = propertyOwnerName(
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
              {!isAccessible && (
                <p className="notice warning">
                  {selectedDistrict.lockedReason}
                </p>
              )}
              {isOwner ? (
                <div className="property-actions">
                  <p className="muted">You own this property.</p>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      const salePrice = Math.floor(
                        (property.bookValueCents * 8_500) / 10_000,
                      );
                      if (
                        window.confirm(
                          "Sell " +
                            definition.name +
                            " for " +
                            formatMoney(salePrice) +
                            "? Any active tenant will remain in place.",
                        )
                      )
                        onCommand({
                          type: "sellProperty",
                          propertyId: definition.id,
                        });
                    }}
                  >
                    Sell property
                  </button>
                </div>
              ) : (
                <div className="property-actions">
                  {property.forSale && (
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
                  {property.forLease && (
                    <button
                      type="button"
                      disabled={loading || !isAccessible || cash < depositCents}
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
                  {lease && !property.forSale && !property.forLease && (
                    <p className="muted">
                      This occupied property is not currently listed for lease.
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

function propertyOwnerName(
  initialOwnerId: string,
  initialOwnerName: string,
  ownerId: string,
  playerId: string,
): string {
  if (ownerId === playerId) return "You";
  if (ownerId === PROPERTY_MARKET_OWNER_ID) return "Property Exchange";
  return ownerId === initialOwnerId ? initialOwnerName : "Private owner";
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
