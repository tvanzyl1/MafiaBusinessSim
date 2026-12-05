import type { EventTargetType } from "../engine/types";

export type EventEffect =
  | { kind: "cash"; cents: number; payer: "player" | "business" }
  | { kind: "heat"; amount: number; target: "player" | "business" | "district" }
  | { kind: "stock_loss"; units: number }
  | { kind: "closure"; minutes: number }
  | { kind: "investigation"; severity: 1 | 2 | 3 };
export type EventChoiceDefinition = {
  id: string;
  label: string;
  effects: readonly EventEffect[];
};
export type EventDefinition = {
  id: string;
  headline: string;
  body: string;
  targetType: EventTargetType;
  weight: number;
  cooldownMinutes: number;
  critical: boolean;
  defaultChoiceId: string;
  deadlineMinutes: number;
  chainEventId?: string;
  choices: readonly [EventChoiceDefinition, EventChoiceDefinition];
};

const DAY = 1_440;
function incident(
  id: string,
  headline: string,
  body: string,
  targetType: EventTargetType,
  critical: boolean,
  costCents: number,
  heatOnDecline: number,
  extra: readonly EventEffect[] = [],
  chainEventId?: string,
): EventDefinition {
  const payer = targetType === "business" ? "business" : "player";
  const heatTarget =
    targetType === "business"
      ? "business"
      : targetType === "district"
        ? "district"
        : "player";
  return {
    id,
    headline,
    body,
    targetType,
    weight: 100,
    cooldownMinutes: 3 * DAY,
    critical,
    defaultChoiceId: "respond",
    deadlineMinutes: 12 * 60,
    ...(chainEventId ? { chainEventId } : {}),
    choices: [
      {
        id: "respond",
        label: critical ? "Handle through counsel" : "Address the issue",
        effects: [
          { kind: "cash", cents: -costCents, payer },
          { kind: "heat", amount: -2, target: heatTarget },
        ],
      },
      {
        id: "decline",
        label: "Decline and accept the risk",
        effects: [
          { kind: "heat", amount: heatOnDecline, target: heatTarget },
          ...extra,
        ],
      },
    ],
  };
}

const corruptionEncounter: EventDefinition = {
  id: "event.corruption.encounter",
  headline: "A dubious offer",
  body: "An unnamed intermediary hints at improper influence. Any outcome is fictional and abstract.",
  targetType: "player",
  weight: 100,
  cooldownMinutes: 3 * DAY,
  critical: true,
  defaultChoiceId: "decline",
  deadlineMinutes: 12 * 60,
  choices: [
    {
      id: "pay-cost",
      label: "Pay a fictional influence cost",
      effects: [
        { kind: "cash", cents: -1_500, payer: "player" },
        { kind: "heat", amount: -4, target: "player" },
      ],
    },
    {
      id: "decline",
      label: "Decline and accept the risk",
      effects: [
        { kind: "heat", amount: 12, target: "player" },
        { kind: "investigation", severity: 3 },
      ],
    },
  ],
};

export const EVENT_DEFINITIONS: readonly EventDefinition[] = [
  incident(
    "event.rent.review",
    "Lease terms reviewed",
    "A routine property notice asks you to confirm the current arrangement.",
    "player",
    false,
    250,
    1,
  ),
  incident(
    "event.press.profile",
    "A local paper calls",
    "A reporter is asking about your growing profile around San Palmera.",
    "player",
    false,
    0,
    2,
  ),
  incident(
    "event.civic.cleanup",
    "Neighborhood clean-up",
    "A neighborhood group is collecting modest contributions for a clean-up.",
    "district",
    false,
    500,
    0,
  ),
  incident(
    "event.police.interview",
    "Request for an interview",
    "A fictional police inquiry requests a response through the proper channels.",
    "player",
    true,
    2_500,
    8,
    [{ kind: "investigation", severity: 2 }],
    "event.legal.request",
  ),
  incident(
    "event.legal.request",
    "Legal papers arrive",
    "A follow-up request needs a decision before its stated deadline.",
    "player",
    true,
    3_500,
    10,
    [{ kind: "investigation", severity: 2 }],
  ),
  corruptionEncounter,
  incident(
    "event.neighborhood.rumor",
    "A rumor makes the rounds",
    "A small rumor is circulating and may fade if left alone.",
    "district",
    false,
    0,
    2,
  ),
  incident(
    "event.equipment.failure",
    "Equipment needs attention",
    "A piece of business equipment has failed during normal use.",
    "business",
    false,
    1_200,
    2,
    [{ kind: "stock_loss", units: 2 }],
  ),
  incident(
    "event.celebrity.visit",
    "Unexpected celebrity visit",
    "A recognizable local visitor stopped by and staff want to make the most of it.",
    "business",
    false,
    800,
    0,
  ),
  incident(
    "event.negative.review",
    "A negative review appears",
    "A customer review has begun to circulate in the neighborhood.",
    "business",
    false,
    300,
    1,
  ),
  incident(
    "event.popular.evening",
    "A popular evening",
    "Foot traffic is stronger than usual and the business has a chance to respond.",
    "business",
    false,
    600,
    0,
  ),
  incident(
    "event.rent.increase",
    "Property rent review",
    "The landlord has proposed a revised rent for the next lease period.",
    "business",
    false,
    1_000,
    1,
  ),
  incident(
    "event.stock.shortage",
    "Supplier stock is tight",
    "A supplier reports a short-term shortage affecting the next order.",
    "business",
    false,
    700,
    1,
    [{ kind: "stock_loss", units: 3 }],
  ),
  incident(
    "event.supplier.discount",
    "Supplier offers a discount",
    "A supplier offers a small one-time credit on a future order.",
    "business",
    false,
    0,
    0,
  ),
  incident(
    "event.delivery.delay",
    "Shipment delayed",
    "A routine transport disruption delays an incoming shipment.",
    "business",
    false,
    500,
    1,
  ),
  incident(
    "event.partial.shipment",
    "Shipment arrives short",
    "A delivery receipt lists fewer units than the order requested.",
    "business",
    false,
    400,
    1,
    [{ kind: "stock_loss", units: 2 }],
  ),
  incident(
    "event.employee.resignation",
    "Employee considers leaving",
    "A crew member has asked to discuss their future with the business.",
    "business",
    false,
    900,
    2,
  ),
  incident(
    "event.salary.request",
    "Salary request",
    "An employee has asked to review their daily pay.",
    "business",
    false,
    1_000,
    1,
  ),
  incident(
    "event.staff.praise",
    "Staff praise the workplace",
    "An employee reports that the team is working well together.",
    "business",
    false,
    0,
    0,
  ),
  incident(
    "event.employee.absence",
    "Employee unavailable",
    "An employee will be unavailable for a short period.",
    "business",
    false,
    500,
    1,
  ),
  incident(
    "event.police.inspection",
    "Inspection notice",
    "A business receives a fictional inspection notice. Outcomes are abstract and not guaranteed.",
    "business",
    true,
    2_000,
    10,
    [
      { kind: "closure", minutes: 360 },
      { kind: "investigation", severity: 2 },
    ],
    "event.legal.request",
  ),
  incident(
    "event.temporary.closure",
    "Temporary closure order",
    "An authority has ordered a short temporary closure pending review.",
    "business",
    true,
    1_000,
    12,
    [
      { kind: "closure", minutes: 720 },
      { kind: "investigation", severity: 3 },
    ],
  ),
  incident(
    "event.vehicle.breakdown",
    "Vehicle breakdown",
    "A vehicle has developed a mechanical problem during ordinary use.",
    "vehicle",
    false,
    1_500,
    0,
  ),
  incident(
    "event.rival.purchase",
    "Property changes hands",
    "A property transaction has been reported in the district.",
    "district",
    false,
    0,
    1,
  ),
  incident(
    "event.new.competitor",
    "New competitor opens",
    "A new local competitor is drawing attention in the district.",
    "district",
    false,
    0,
    1,
  ),
  incident(
    "event.district.dispute",
    "District dispute",
    "A public dispute has raised tension across the district.",
    "district",
    true,
    1_000,
    8,
    [{ kind: "investigation", severity: 2 }],
  ),
  incident(
    "event.garage.supplier-showcase",
    "Parts supplier showcase",
    "A local parts wholesaler is holding a small trade showcase for independent garages.",
    "business",
    false,
    1_200,
    1,
  ),
  incident(
    "event.bar.neighborhood-music",
    "Neighborhood music night",
    "A community group offers to coordinate a low-key music night with local businesses.",
    "business",
    false,
    2_500,
    2,
  ),
  incident(
    "event.business-records-review",
    "Small-business records clinic",
    "A local accountant is offering a practical records review for independent operators.",
    "player",
    false,
    1_800,
    1,
  ),
];

export const EVENT_CHECK_INTERVAL_MINUTES = DAY;
export const HEAT_RECOVERY_INTERVAL_MINUTES = DAY;
export const EVENT_CHAIN_DEPTH_LIMIT = 3;
export const MAX_PENDING_EVENTS = 5;
export const MAX_EVENT_HISTORY = 200;
export const MAX_NEWS_HISTORY = 100;
export const MAX_HEAT = 100;
export const DAILY_PLAYER_HEAT_DECAY = 2;
export const DAILY_LOCAL_HEAT_DECAY = 1;

export function validateEventContent(): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const definition of EVENT_DEFINITIONS) {
    if (
      ids.has(definition.id) ||
      !definition.id.trim() ||
      !definition.headline.trim() ||
      !definition.body.trim() ||
      !Number.isSafeInteger(definition.weight) ||
      definition.weight <= 0 ||
      !Number.isSafeInteger(definition.cooldownMinutes) ||
      definition.cooldownMinutes < 0 ||
      !Number.isSafeInteger(definition.deadlineMinutes) ||
      definition.deadlineMinutes <= 0 ||
      definition.choices.length !== 2 ||
      !definition.choices.some(
        (choice) => choice.id === definition.defaultChoiceId,
      )
    )
      errors.push(`Event ${definition.id} has invalid identity or tuning.`);
    ids.add(definition.id);
    const choiceIds = new Set<string>();
    for (const choice of definition.choices) {
      if (choiceIds.has(choice.id) || !choice.id.trim() || !choice.label.trim())
        errors.push(
          `Event ${definition.id} has an invalid or duplicated choice.`,
        );
      choiceIds.add(choice.id);
      for (const effect of choice.effects) {
        if (
          (effect.kind === "cash" &&
            (!Number.isSafeInteger(effect.cents) ||
              Math.abs(effect.cents) > 1_000_000_000)) ||
          (effect.kind === "heat" &&
            (!Number.isSafeInteger(effect.amount) ||
              Math.abs(effect.amount) > 100)) ||
          (effect.kind === "stock_loss" &&
            (!Number.isSafeInteger(effect.units) || effect.units < 0)) ||
          (effect.kind === "closure" &&
            (!Number.isSafeInteger(effect.minutes) || effect.minutes <= 0)) ||
          (effect.kind === "investigation" &&
            ![1, 2, 3].includes(effect.severity))
        )
          errors.push(`Event ${definition.id} has an invalid effect.`);
      }
    }
    if (
      definition.chainEventId &&
      !EVENT_DEFINITIONS.some(
        (candidate) => candidate.id === definition.chainEventId,
      )
    )
      errors.push(`Event ${definition.id} chains to a missing definition.`);
  }
  return errors;
}
