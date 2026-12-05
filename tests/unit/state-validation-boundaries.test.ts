import { describe, expect, it } from "vitest";
import {
  CONTACT_DEFINITIONS,
  JOB_DEFINITIONS,
} from "../../src/content/personal";
import { createInitialState, validateState } from "../../src/engine";
import type { GameState } from "../../src/engine/types";

function initial(): GameState {
  const result = createInitialState({ seed: 8419, startingCashCents: 500_000 });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

type Corruption = (state: GameState) => void;

describe("M16 simulation state validation boundaries", () => {
  it("rejects invalid root, personal, property, schedule and request state", () => {
    const valid = initial();
    const nonFallbackJob = JOB_DEFINITIONS.find(
      (job) => !job.guaranteedFallback,
    )!;
    const knownContact = CONTACT_DEFINITIONS[0]!;
    const invalidStates: Array<[string, Corruption]> = [
      ["old state version", (state) => (state.stateVersion = 12)],
      ["negative revision", (state) => (state.revision = -1)],
      ["negative simulation clock", (state) => (state.clockMinute = -1)],
      [
        "unknown RNG algorithm",
        (state) =>
          (state.rng.algorithm = "unknown" as GameState["rng"]["algorithm"]),
      ],
      [
        "unsupported RNG version",
        (state) => (state.rng.version = 2 as GameState["rng"]["version"]),
      ],
      ["zero RNG state", (state) => (state.rng.state = 0)],
      ["missing player ID", (state) => (state.playerId = "")],
      ["invalid next ID", (state) => (state.nextId = 0)],
      [
        "missing cash account",
        (state) => delete state.accounts["account.player.cash"],
      ],
      ["blank player name", (state) => (state.personal.playerName = " ")],
      [
        "overlong player name",
        (state) => (state.personal.playerName = "n".repeat(81)),
      ],
      [
        "unknown difficulty",
        (state) =>
          (state.personal.difficulty =
            "unknown" as GameState["personal"]["difficulty"]),
      ],
      [
        "unknown housing",
        (state) =>
          (state.personal.housingId =
            "housing.unknown" as GameState["personal"]["housingId"]),
      ],
      [
        "negative personal arrears",
        (state) => (state.personal.arrearsCents = -1),
      ],
      [
        "arrears ledger mismatch",
        (state) => (state.accounts["account.player.arrears"]!.balanceCents = 1),
      ],
      [
        "reputation below range",
        (state) => (state.personal.streetReputation = -1),
      ],
      [
        "reputation above range",
        (state) => (state.personal.streetReputation = 101),
      ],
      [
        "offer refresh not in future",
        (state) => (state.personal.nextOfferRefreshMinute = state.clockMinute),
      ],
      [
        "unknown contact",
        (state) =>
          state.personal.contacts.push({
            id: "contact.unknown",
            name: "Unknown",
            role: "unknown",
            metMinute: 0,
          }),
      ],
      [
        "contact met in the future",
        (state) =>
          state.personal.contacts.push({
            id: knownContact.id,
            name: knownContact.namePool[0]!,
            role: knownContact.role,
            metMinute: state.clockMinute + 1,
          }),
      ],
      [
        "expired job offer",
        (state) =>
          state.personal.offers.push({
            offerId: "expired-offer",
            definitionId: nonFallbackJob.id,
            expiresAtMinute: state.clockMinute,
          }),
      ],
      [
        "guaranteed fallback listed as rotating offer",
        (state) =>
          state.personal.offers.push({
            offerId: "fallback-offer",
            definitionId: "job.wash-vehicles",
            expiresAtMinute: state.clockMinute + 1,
          }),
      ],
      [
        "invalid vehicle owner record",
        (state) => (state.realEstate.properties[0]!.ownerId = " "),
      ],
      [
        "negative property arrears",
        (state) => (state.realEstate.arrearsCents = -1),
      ],
      [
        "duplicate or blank request IDs",
        (state) => state.appliedRequestIds.push(state.appliedRequestIds[0]!),
      ],
      [
        "scheduled task due at current minute",
        (state) => (state.scheduledTasks[0]!.dueMinute = state.clockMinute),
      ],
      [
        "negative scheduled task phase",
        (state) => (state.scheduledTasks[0]!.phase = -1),
      ],
      [
        "invalid vehicle definition",
        (state) =>
          state.personal.vehicles.push({
            vehicleId: "vehicle-invalid",
            definitionId: "vehicle.unknown",
            purchasedMinute: 0,
            cargoCapacityUnits: 0,
            upgradeLevel: 0,
            condition: 100,
            assignedOperationId: null,
          }),
      ],
    ];

    expect(validateState(valid).ok).toBe(true);
    for (const [label, corrupt] of invalidStates) {
      const candidate = structuredClone(valid);
      corrupt(candidate);
      expect(validateState(candidate).ok, label).toBe(false);
    }
  });
});
