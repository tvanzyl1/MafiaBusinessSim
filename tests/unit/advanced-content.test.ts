import { describe, expect, it } from "vitest";
import {
  BUSINESS_DEFINITIONS,
  validateBusinessContent,
} from "../../src/content/business";
import {
  EVENT_DEFINITIONS,
  validateEventContent,
} from "../../src/content/events";
import {
  CONTACT_DEFINITIONS,
  JOB_DEFINITIONS,
  VEHICLE_DEFINITIONS,
  validatePersonalContent,
} from "../../src/content/personal";
import { validateWorkforceContent } from "../../src/content/workforce";

describe("M14 declarative content", () => {
  it("validates the approved garage, bar, box truck, contacts, jobs and events", () => {
    expect(validateBusinessContent()).toEqual([]);
    expect(validatePersonalContent()).toEqual([]);
    expect(validateWorkforceContent()).toEqual([]);
    expect(validateEventContent()).toEqual([]);
    expect(BUSINESS_DEFINITIONS.map((entry) => entry.id)).toContain(
      "business.garage",
    );
    expect(
      BUSINESS_DEFINITIONS.find((entry) => entry.id === "business.bar"),
    ).toMatchObject({
      openingHour: 18,
      closingHour: 4,
      resourceId: "resource.beverages",
    });
    expect(
      VEHICLE_DEFINITIONS.find((entry) => entry.id === "vehicle.box-truck")
        ?.upgrade,
    ).toBeDefined();
    expect(CONTACT_DEFINITIONS.map((entry) => entry.id)).toEqual(
      expect.arrayContaining([
        "contact.june-loan-officer",
        "contact.frankie-parts-supplier",
      ]),
    );
    expect(JOB_DEFINITIONS.map((entry) => entry.unlockContactId)).toEqual(
      expect.arrayContaining([
        "contact.june-loan-officer",
        "contact.frankie-parts-supplier",
      ]),
    );
    expect(EVENT_DEFINITIONS.map((entry) => entry.id)).toEqual(
      expect.arrayContaining([
        "event.garage.supplier-showcase",
        "event.bar.neighborhood-music",
        "event.business-records-review",
      ]),
    );
  });
});
