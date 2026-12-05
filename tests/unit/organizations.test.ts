import { describe, expect, it } from "vitest";
import {
  ORGANIZATION_DEFINITIONS,
  validateOrganizationContent,
} from "../../src/content/organizations";
import {
  advance,
  canonicalState,
  createInitialState,
  execute,
  validateState,
} from "../../src/engine";
import type { GameState } from "../../src/engine";

function initial(cash = 2_000_000): GameState {
  const result = createInitialState({
    seed: 1986,
    startingCashCents: cash,
    playerName: "Mia Chen",
  });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function apply(state: GameState, command: Record<string, unknown>): GameState {
  const result = execute(state, {
    ...command,
    requestId: `organization:${state.revision}:${String(command.type)}`,
  } as Parameters<typeof execute>[1]);
  if (!result.ok)
    throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}

function readyToFound(): GameState {
  let state = initial();
  state = apply(state, {
    type: "buyProperty",
    propertyId: "property.southside-market-stall",
  });
  state.personal.streetReputation = 15;
  return state;
}

describe("M09 organizations, affiliation and permissions", () => {
  it("loads the fixed major factions and enforces one active affiliation", () => {
    let state = initial();
    expect(validateOrganizationContent()).toEqual([]);
    expect(ORGANIZATION_DEFINITIONS).toHaveLength(4);
    const moretti = state.organizationState.organizations.find(
      (entry) => entry.definitionId === "faction.moretti-family",
    )!;
    expect(
      state.realEstate.properties.find(
        (entry) => entry.propertyId === moretti.basePropertyId,
      ),
    ).toMatchObject({
      ownerId: moretti.organizationId,
      bookValueCents: expect.any(Number),
    });
    expect(
      state.accounts[moretti.propertyAssetAccountId]?.balanceCents,
    ).toBeGreaterThan(0);
    const joined = execute(state, {
      type: "joinOrganization",
      requestId: "org:join:moretti",
      organizationId: moretti.organizationId,
    });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    state = joined.value;
    const before = canonicalState(state);
    const secondJoin = execute(state, {
      type: "joinOrganization",
      requestId: "org:join:viper",
      organizationId: "organization.vipers",
    });
    expect(secondJoin).toMatchObject({
      ok: false,
      error: { code: "INVALID_OPERATION" },
    });
    expect(canonicalState(state)).toBe(before);
  });

  it("keeps organization funds separate, records transfers, and rejects unauthorized withdrawals", () => {
    let state = apply(initial(), {
      type: "joinOrganization",
      organizationId: "organization.moretti-family",
    });
    const before = canonicalState(state);
    const rejected = execute(state, {
      type: "transferOrganizationFunds",
      requestId: "org:withdraw:unauthorized",
      organizationId: "organization.moretti-family",
      amountCents: 100,
      direction: "to_player",
    });
    expect(rejected).toMatchObject({
      ok: false,
      error: { code: "INVALID_OPERATION" },
    });
    expect(canonicalState(state)).toBe(before);
    state = apply(state, {
      type: "transferOrganizationFunds",
      organizationId: "organization.moretti-family",
      amountCents: 1_000,
      direction: "to_organization",
    });
    expect(state.accounts["account.player.cash"]!.balanceCents).toBe(1_999_000);
    expect(
      state.accounts[
        "account.organization.organization.moretti-family.treasury"
      ]!.balanceCents,
    ).toBe(1_501_000);
    expect(state.journal.at(-1)?.cause).toBe("organization_transfer");
    expect(
      state.organizationState.relationships.find(
        (entry) => entry.personId === state.playerId,
      )?.score,
    ).toBe(40);
    expect(validateState(state).ok).toBe(true);
  });

  it("rejects member assignments without authority and leaves state unchanged", () => {
    const state = apply(initial(), {
      type: "joinOrganization",
      organizationId: "organization.moretti-family",
    });
    const member = state.organizationState.members.find(
      (entry) => entry.personId === state.playerId && entry.status === "active",
    )!;
    const before = canonicalState(state);
    const rejected = execute(state, {
      type: "assignOrganizationMember",
      requestId: "org:assign:unauthorized",
      organizationId: member.organizationId,
      memberId: member.memberId,
      districtId: "district.southside",
    });
    expect(rejected).toMatchObject({
      ok: false,
      error: { code: "INVALID_OPERATION" },
    });
    expect(canonicalState(state)).toBe(before);
  });

  it("progresses membership rank through standing without granting leadership succession", () => {
    let state = apply(initial(), {
      type: "joinOrganization",
      organizationId: "organization.vipers",
    });
    state = apply(state, {
      type: "transferOrganizationFunds",
      organizationId: "organization.vipers",
      amountCents: 100_000,
      direction: "to_organization",
    });
    const promoted = apply(state, {
      type: "promotePlayerMembership",
      organizationId: "organization.vipers",
    });
    const membership = promoted.organizationState.members.find(
      (entry) =>
        entry.personId === promoted.playerId && entry.status === "active",
    )!;
    expect(membership.rank).toBe("member");
    expect(membership.rank).not.toBe("boss");
    expect(
      promoted.organizationState.organizations.find(
        (entry) => entry.organizationId === membership.organizationId,
      )?.leaderMemberId,
    ).not.toBe(membership.memberId);
  });

  it("requires founding conditions and preserves personal property when the founder leaves", () => {
    const belowThreshold = initial(600_000);
    const invalid = execute(belowThreshold, {
      type: "foundOrganization",
      requestId: "org:found:low-rep",
      name: "Palm Circle",
      basePropertyId: "property.southside-market-stall",
      recruitContactId: "contact.eddie-mechanic",
    });
    expect(invalid).toMatchObject({
      ok: false,
      error: { code: "INVALID_OPERATION" },
    });

    let state = readyToFound();
    const propertyBefore = state.realEstate.properties.find(
      (property) => property.propertyId === "property.southside-market-stall",
    )!;
    const found = execute(state, {
      type: "foundOrganization",
      requestId: "org:found:valid",
      name: "Palm Circle",
      basePropertyId: propertyBefore.propertyId,
      recruitContactId: "contact.eddie-mechanic",
    });
    if (!found.ok) throw new Error(found.error.message);
    expect(found.ok).toBe(true);
    if (!found.ok) return;
    state = found.value;
    const organization = state.organizationState.organizations.find(
      (entry) => entry.name === "Palm Circle",
    )!;
    const recruit = state.organizationState.members.find(
      (entry) =>
        entry.organizationId === organization.organizationId &&
        entry.personId === "contact.eddie-mechanic",
    )!;
    expect(organization.kind).toBe("player_founded");
    expect(recruit.rank).toBe("associate");
    expect(state.accounts[organization.treasuryAccountId]?.balanceCents).toBe(
      0,
    );

    state = apply(state, {
      type: "assignOrganizationMember",
      organizationId: organization.organizationId,
      memberId: recruit.memberId,
      districtId: "district.southside",
    });
    state = apply(state, {
      type: "transferOrganizationFunds",
      organizationId: organization.organizationId,
      amountCents: 25_000,
      direction: "to_organization",
    });
    state = apply(state, { type: "leaveOrganization" });
    const left = state.organizationState.members.find(
      (entry) =>
        entry.memberId ===
        state.organizationState.organizations.find(
          (entry) => entry.organizationId === organization.organizationId,
        )!.leaderMemberId,
    )!;
    expect(left).toMatchObject({
      status: "left",
      permissions: [],
      assignedDistrictId: null,
    });
    expect(
      state.organizationState.organizations.find(
        (entry) => entry.organizationId === organization.organizationId,
      )?.status,
    ).toBe("dissolved");
    expect(state.accounts[organization.treasuryAccountId]?.balanceCents).toBe(
      25_000,
    );
    expect(
      state.realEstate.properties.find(
        (property) => property.propertyId === propertyBefore.propertyId,
      )?.ownerId,
    ).toBe(state.playerId);
    expect(
      state.organizationState.members.find(
        (entry) => entry.memberId === recruit.memberId,
      )?.status,
    ).toBe("left");
    expect(validateState(state).ok).toBe(true);
  });

  it("accepts an active property lease as the founding base and enforces the cash boundary", () => {
    let state = initial(506_000);
    state.personal.streetReputation = 15;
    state = apply(state, {
      type: "leaseProperty",
      propertyId: "property.southside-market-stall",
    });
    const before = canonicalState(state);
    const belowCashThreshold = execute(state, {
      type: "foundOrganization",
      requestId: "org:found:cash-boundary",
      name: "Palm Circle",
      basePropertyId: "property.southside-market-stall",
      recruitContactId: "contact.eddie-mechanic",
    });
    expect(belowCashThreshold).toMatchObject({
      ok: false,
      error: { code: "INSUFFICIENT_FUNDS" },
    });
    expect(canonicalState(state)).toBe(before);

    state = initial();
    state.personal.streetReputation = 15;
    state = apply(state, {
      type: "leaseProperty",
      propertyId: "property.southside-market-stall",
    });
    const found = execute(state, {
      type: "foundOrganization",
      requestId: "org:found:lease-base",
      name: "Lease Base Group",
      basePropertyId: "property.southside-market-stall",
      recruitContactId: "contact.eddie-mechanic",
    });
    expect(found.ok).toBe(true);
    if (!found.ok) return;
    expect(
      found.value.organizationState.organizations.find(
        (entry) => entry.name === "Lease Base Group",
      )?.basePropertyId,
    ).toBe("property.southside-market-stall");
  });

  it("awards bounded street reputation once when paid work completes", () => {
    let state = initial();
    state = apply(state, {
      type: "startJob",
      offerId: "offer.guaranteed-fallback",
    });
    const completed = advance(state, 15);
    expect(completed.ok).toBe(true);
    if (!completed.ok) return;
    expect(completed.value.personal.streetReputation).toBe(2);
    expect(validateState(completed.value).ok).toBe(true);
  });
});
