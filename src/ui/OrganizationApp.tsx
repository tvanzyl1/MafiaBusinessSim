import { useMemo, useState } from "react";
import { DISTRICT_DEFINITIONS, PROPERTY_DEFINITIONS } from "../content/city";
import {
  ORGANIZATION_FOUNDING_REQUIREMENTS,
  ORGANIZATION_DEFINITIONS,
} from "../content/organizations";
import type { OrganizationCommand } from "../engine";
import type { SaveEnvelope } from "../persistence/save";

type OrganizationAction = OrganizationCommand extends infer Command
  ? Command extends { requestId: string }
    ? Omit<Command, "requestId">
    : never
  : never;

export function OrganizationApp({
  envelope,
  loading,
  onCommand,
}: {
  envelope: SaveEnvelope;
  loading: boolean;
  onCommand: (command: OrganizationAction) => void;
}) {
  const state = envelope.gameState;
  const organizationState = state.organizationState;
  const member = organizationState.members.find(
    (entry) => entry.personId === state.playerId && entry.status === "active",
  );
  const organization = organizationState.organizations.find(
    (entry) => entry.organizationId === member?.organizationId,
  );
  const [organizationName, setOrganizationName] = useState("");
  const [basePropertyId, setBasePropertyId] = useState("");
  const [contactId, setContactId] = useState("");
  const [transferDollars, setTransferDollars] = useState("10");
  const ownedOrLeasedPropertyIds = useMemo(() => {
    const ids = new Set(
      state.realEstate.properties
        .filter((property) => property.ownerId === state.playerId)
        .map((property) => property.propertyId),
    );
    for (const lease of state.realEstate.leases) {
      if (lease.status === "active" && lease.tenantId === state.playerId)
        ids.add(lease.propertyId);
    }
    return ids;
  }, [state]);
  const availableContacts = state.personal.contacts.filter(
    (contact) =>
      !organizationState.members.some(
        (entry) => entry.personId === contact.id && entry.status === "active",
      ),
  );
  const availableProperties = PROPERTY_DEFINITIONS.filter((property) =>
    ownedOrLeasedPropertyIds.has(property.id),
  );
  const cash = state.accounts["account.player.cash"]?.balanceCents ?? 0;
  const standing =
    organizationState.relationships.find(
      (entry) =>
        entry.organizationId === member?.organizationId &&
        entry.personId === state.playerId,
    )?.score ?? 0;
  const transferCents = dollarsToCents(transferDollars);

  return (
    <section className="page-content" aria-labelledby="organization-heading">
      <p className="eyebrow">VICE-NET / ORGANIZATION</p>
      <h1 id="organization-heading">Organizations and affiliations</h1>
      <p className="intro">
        Membership grants rank and permissions. It does not transfer ownership
        of your personal property or businesses.
      </p>

      {member && organization ? (
        <>
          <article className="panel settings-panel">
            <p className="eyebrow">
              {organization.kind === "faction" ? "FACTION" : "PLAYER-FOUNDED"} ·{" "}
              {member.rank.toUpperCase()}
            </p>
            <h2>{organization.name}</h2>
            <p>
              Standing: {standing} / 100 · Joined day{" "}
              {Math.floor(member.joinedMinute / 1_440) + 1}
            </p>
            <p>
              Permissions:{" "}
              {member.permissions.length
                ? member.permissions.join(", ")
                : "Member access"}
            </p>
            {organization.kind === "player_founded" ||
            member.permissions.includes("treasury") ? (
              <p>
                Organization treasury:{" "}
                {formatMoney(
                  state.accounts[organization.treasuryAccountId]
                    ?.balanceCents ?? 0,
                )}
              </p>
            ) : (
              <p>
                Treasury estimate:{" "}
                {treasuryEstimate(
                  state.accounts[organization.treasuryAccountId]
                    ?.balanceCents ?? 0,
                )}
              </p>
            )}
            <p>
              Base:{" "}
              {organization.basePropertyId
                ? propertyName(organization.basePropertyId)
                : "No registered base"}
            </p>
            {member.assignedDistrictId && (
              <p>
                Current assignment: {districtName(member.assignedDistrictId)}
              </p>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={() => onCommand({ type: "leaveOrganization" })}
            >
              Leave organization
            </button>
          </article>

          <section
            className="panel settings-panel"
            aria-labelledby="organization-funds-heading"
          >
            <h2 id="organization-funds-heading">Separate finances</h2>
            <label htmlFor="organization-transfer-amount">
              Transfer amount in USD
            </label>
            <input
              id="organization-transfer-amount"
              inputMode="decimal"
              value={transferDollars}
              onChange={(event) => setTransferDollars(event.target.value)}
            />
            <div className="event-choices">
              <button
                type="button"
                disabled={
                  loading || transferCents === null || transferCents > cash
                }
                onClick={() =>
                  transferCents !== null &&
                  onCommand({
                    type: "transferOrganizationFunds",
                    organizationId: organization.organizationId,
                    amountCents: transferCents,
                    direction: "to_organization",
                  })
                }
              >
                Contribute to treasury
              </button>
              {member.permissions.includes("treasury") && (
                <button
                  type="button"
                  disabled={
                    loading ||
                    transferCents === null ||
                    transferCents >
                      (state.accounts[organization.treasuryAccountId]
                        ?.balanceCents ?? 0)
                  }
                  onClick={() =>
                    transferCents !== null &&
                    onCommand({
                      type: "transferOrganizationFunds",
                      organizationId: organization.organizationId,
                      amountCents: transferCents,
                      direction: "to_player",
                    })
                  }
                >
                  Withdraw from treasury
                </button>
              )}
            </div>
            {member.rank !== "boss" && (
              <button
                type="button"
                disabled={loading || standing < promotionThreshold(member.rank)}
                onClick={() =>
                  onCommand({
                    type: "promotePlayerMembership",
                    organizationId: organization.organizationId,
                  })
                }
              >
                Request next rank
              </button>
            )}
          </section>

          {member.permissions.includes("invite") &&
            availableContacts.length > 0 && (
              <section
                className="panel settings-panel"
                aria-labelledby="organization-recruit-heading"
              >
                <h2 id="organization-recruit-heading">
                  Invite a known contact
                </h2>
                <label htmlFor="organization-contact">Contact</label>
                <select
                  id="organization-contact"
                  value={contactId}
                  onChange={(event) => setContactId(event.target.value)}
                >
                  <option value="">Choose a contact</option>
                  {availableContacts.map((contact) => (
                    <option value={contact.id} key={contact.id}>
                      {contact.name} · {contact.role}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={loading || !contactId}
                  onClick={() =>
                    onCommand({
                      type: "recruitOrganizationMember",
                      organizationId: organization.organizationId,
                      contactId,
                    })
                  }
                >
                  Invite member
                </button>
              </section>
            )}

          <section aria-labelledby="organization-roster-heading">
            <h2 id="organization-roster-heading">Roster and assignments</h2>
            <div className="job-list">
              {organizationState.members
                .filter(
                  (entry) =>
                    entry.organizationId === organization.organizationId,
                )
                .map((entry) => (
                  <article className="panel job-card" key={entry.memberId}>
                    <p className="eyebrow">
                      {entry.rank.toUpperCase()} · {entry.status.toUpperCase()}
                    </p>
                    <h3>
                      {entry.displayName}
                      {entry.personId === state.playerId ? " (you)" : ""}
                    </h3>
                    {entry.assignedDistrictId && (
                      <p>
                        Assigned to {districtName(entry.assignedDistrictId)}
                      </p>
                    )}
                    {entry.status === "active" &&
                      member.permissions.includes("assign") && (
                        <AssignmentControl
                          memberId={entry.memberId}
                          organizationId={organization.organizationId}
                          currentDistrict={entry.assignedDistrictId}
                          loading={loading}
                          onCommand={onCommand}
                        />
                      )}
                    {entry.status === "active" &&
                      member.permissions.includes("promote") &&
                      entry.memberId !== member.memberId &&
                      entry.rank !== "underboss" &&
                      entry.rank !== "boss" && (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() =>
                            onCommand({
                              type: "promoteOrganizationMember",
                              organizationId: organization.organizationId,
                              memberId: entry.memberId,
                            })
                          }
                        >
                          Promote to next rank
                        </button>
                      )}
                  </article>
                ))}
            </div>
          </section>
        </>
      ) : (
        <>
          <article className="panel settings-panel">
            <h2>Join a major faction</h2>
            <p>
              You may hold one formal affiliation at a time. Leaving removes
              your authority and clears your current assignment.
            </p>
            <div className="job-list">
              {ORGANIZATION_DEFINITIONS.map((definition) => {
                const existing = organizationState.organizations.find(
                  (entry) => entry.organizationId === definition.organizationId,
                )!;
                return (
                  <article className="panel job-card" key={definition.id}>
                    <h3>{definition.name}</h3>
                    <p>{definition.description}</p>
                    <p>
                      Leader: {definition.leaderName} · Base:{" "}
                      {propertyName(definition.basePropertyId)}
                    </p>
                    <p>
                      Public activity estimate:{" "}
                      {publicFactionActivity(state, existing.organizationId)}
                    </p>
                    <button
                      type="button"
                      disabled={loading || existing.status !== "active"}
                      onClick={() =>
                        onCommand({
                          type: "joinOrganization",
                          organizationId: existing.organizationId,
                        })
                      }
                    >
                      Join faction
                    </button>
                  </article>
                );
              })}
            </div>
          </article>

          <section
            className="panel settings-panel"
            aria-labelledby="found-organization-heading"
          >
            <h2 id="found-organization-heading">Found an organization</h2>
            <p>
              Requires{" "}
              {formatMoney(
                ORGANIZATION_FOUNDING_REQUIREMENTS.minimumAvailableCashCents,
              )}{" "}
              available cash, street reputation{" "}
              {ORGANIZATION_FOUNDING_REQUIREMENTS.minimumStreetReputation}, a
              property you own or lease, and one known recruit. The cash amount
              is a threshold, not a fee.
            </p>
            <label htmlFor="new-organization-name">Organization name</label>
            <input
              id="new-organization-name"
              maxLength={60}
              value={organizationName}
              onChange={(event) => setOrganizationName(event.target.value)}
            />
            <label htmlFor="organization-base-property">
              Owned or leased base
            </label>
            <select
              id="organization-base-property"
              value={basePropertyId}
              onChange={(event) => setBasePropertyId(event.target.value)}
            >
              <option value="">Choose a property</option>
              {availableProperties.map((property) => (
                <option value={property.id} key={property.id}>
                  {property.name}
                </option>
              ))}
            </select>
            <label htmlFor="organization-founder-contact">First recruit</label>
            <select
              id="organization-founder-contact"
              value={contactId}
              onChange={(event) => setContactId(event.target.value)}
            >
              <option value="">Choose a known contact</option>
              {availableContacts.map((contact) => (
                <option value={contact.id} key={contact.id}>
                  {contact.name} · {contact.role}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={
                loading ||
                cash <
                  ORGANIZATION_FOUNDING_REQUIREMENTS.minimumAvailableCashCents ||
                state.personal.streetReputation <
                  ORGANIZATION_FOUNDING_REQUIREMENTS.minimumStreetReputation ||
                !organizationName.trim() ||
                !basePropertyId ||
                !contactId
              }
              onClick={() =>
                onCommand({
                  type: "foundOrganization",
                  name: organizationName,
                  basePropertyId,
                  recruitContactId: contactId,
                })
              }
            >
              Found organization
            </button>
          </section>
        </>
      )}
    </section>
  );
}

function AssignmentControl({
  memberId,
  organizationId,
  currentDistrict,
  loading,
  onCommand,
}: {
  memberId: string;
  organizationId: string;
  currentDistrict: string | null;
  loading: boolean;
  onCommand: (command: OrganizationAction) => void;
}) {
  const [districtId, setDistrictId] = useState(currentDistrict ?? "");
  return (
    <div className="assignment-control">
      <label htmlFor={`assignment-${memberId}`}>District assignment</label>
      <select
        id={`assignment-${memberId}`}
        value={districtId}
        onChange={(event) => setDistrictId(event.target.value)}
      >
        <option value="">Unassigned</option>
        {DISTRICT_DEFINITIONS.map((district) => (
          <option value={district.id} key={district.id}>
            {district.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={loading || districtId === (currentDistrict ?? "")}
        onClick={() =>
          onCommand({
            type: "assignOrganizationMember",
            organizationId,
            memberId,
            districtId: districtId || null,
          })
        }
      >
        Update assignment
      </button>
    </div>
  );
}

function promotionThreshold(rank: string): number {
  const ranks = [
    "associate",
    "member",
    "soldier",
    "captain",
    "lieutenant",
    "underboss",
    "boss",
  ];
  const index = ranks.indexOf(rank);
  return 40 + (index + 1) * 10;
}

function dollarsToCents(value: string): number | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const [dollars, fraction = ""] = value.trim().split(".");
  const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

function propertyName(propertyId: string): string {
  return (
    PROPERTY_DEFINITIONS.find((property) => property.id === propertyId)?.name ??
    "Not set"
  );
}

function districtName(districtId: string): string {
  return (
    DISTRICT_DEFINITIONS.find((district) => district.id === districtId)?.name ??
    districtId
  );
}

function formatMoney(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function treasuryEstimate(cents: number): string {
  if (cents < 100_000) return "strained";
  if (cents < 500_000) return "limited";
  if (cents < 1_000_000) return "steady";
  return "strong";
}

function publicFactionActivity(state: SaveEnvelope["gameState"], id: string) {
  const businesses = state.businessState.businesses.filter(
    (business) => business.ownerId === id && business.status === "active",
  ).length;
  const properties = state.realEstate.properties.filter(
    (property) => property.ownerId === id,
  ).length;
  if (businesses > 0) return "operating locally";
  if (properties > 1) return "expanding holdings";
  return "quiet";
}
