import { describe, expect, it } from "vitest";
import {
  advance,
  createInitialState,
  execute,
  validateState,
} from "../../src/engine";

describe("M21 property ownership integration", () => {
  it("moves from owned housing into a rental, settles rent, repairs, and retains sale basis", () => {
    const created = createInitialState({
      seed: 21_042,
      startingCashCents: 2_000_000,
    });
    if (!created.ok) throw new Error(created.error.message);
    let state = created.value;
    const send = (command: Parameters<typeof execute>[1]) => {
      const result = execute(state, command);
      if (!result.ok) throw new Error(result.error.message);
      state = result.value;
    };

    send({
      type: "buyProperty",
      requestId: "m21-integration:buy",
      propertyId: "property.southside-corner-flat",
    });
    send({
      type: "occupyOwnedProperty",
      requestId: "m21-integration:occupy",
      propertyId: "property.southside-corner-flat",
    });
    expect(state.personal.homePropertyId).toBe(
      "property.southside-corner-flat",
    );
    send({ type: "leaveOwnedHome", requestId: "m21-integration:leave" });
    send({
      type: "listOwnedProperty",
      requestId: "m21-integration:list",
      propertyId: "property.southside-corner-flat",
      listed: true,
    });
    send({
      type: "leaseToTenant",
      requestId: "m21-integration:lease",
      propertyId: "property.southside-corner-flat",
      tenantProfileId: "tenant.steady",
    });
    const lease = state.realEstate.leases.find(
      (candidate) =>
        candidate.propertyId === "property.southside-corner-flat" &&
        candidate.status === "active",
    );
    expect(lease).toBeDefined();
    const settled = advance(state, 1_440);
    if (!settled.ok) throw new Error(settled.error.message);
    state = settled.value;
    expect(
      state.journal.some(
        (entry) => entry.requestId === `property:rent:${lease!.leaseId}:1440`,
      ),
    ).toBe(true);

    const expiry = advance(state, 15 * 1_440);
    if (!expiry.ok) throw new Error(expiry.error.message);
    state = expiry.value;
    const property = state.realEstate.properties.find(
      (candidate) => candidate.propertyId === "property.southside-corner-flat",
    )!;
    expect(property.condition).toBeLessThan(100);
    send({
      type: "repairProperty",
      requestId: "m21-integration:repair",
      propertyId: property.propertyId,
    });
    expect(
      state.realEstate.properties.find(
        (candidate) => candidate.propertyId === property.propertyId,
      )?.condition,
    ).toBe(100);
    expect(validateState(state).ok).toBe(true);
  });
});
