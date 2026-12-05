import { CONTACT_DEFINITIONS, JOB_DEFINITIONS } from "./personal";

export type CampaignRank =
  | "associate"
  | "member"
  | "soldier"
  | "captain"
  | "lieutenant"
  | "underboss"
  | "boss";

export type CampaignPredicate =
  | { kind: "lifetime_income"; amountCents: number }
  | { kind: "contact_count"; count: number }
  | { kind: "transport_or_property" }
  | { kind: "completed_jobs"; count: number }
  | { kind: "active_business_revenue"; amountCents: number }
  | { kind: "membership_rank"; minimum: CampaignRank }
  | { kind: "organization_members"; count: number }
  | { kind: "street_reputation"; minimum: number }
  | { kind: "active_employees"; count: number }
  | { kind: "active_businesses"; count: number }
  | { kind: "managed_businesses"; count: number }
  | { kind: "district_share"; minimumPercent: number }
  | { kind: "sustained_district_share"; minimumPercent: number; days: number }
  | { kind: "profitable_businesses"; count: number }
  | { kind: "elapsed_days"; days: number }
  | { kind: "objective_complete"; objectiveId: string };

export type CampaignPathDefinition = {
  id: string;
  label: string;
  requirements: readonly CampaignPredicate[];
};

export type CampaignObjectiveDefinition = {
  id: string;
  chapter: number;
  title: string;
  summary: string;
  rewardCents: number;
  paths: readonly CampaignPathDefinition[];
};

const earned = (amountCents: number): CampaignPredicate => ({
  kind: "lifetime_income",
  amountCents,
});
const contacts = (count: number): CampaignPredicate => ({
  kind: "contact_count",
  count,
});
const businessCount = (count: number): CampaignPredicate => ({
  kind: "active_businesses",
  count,
});
const employees = (count: number): CampaignPredicate => ({
  kind: "active_employees",
  count,
});
const rank = (minimum: CampaignRank): CampaignPredicate => ({
  kind: "membership_rank",
  minimum,
});

export const CAMPAIGN_OBJECTIVES: readonly CampaignObjectiveDefinition[] = [
  {
    id: "chapter.nobody",
    chapter: 1,
    title: "Nobody",
    summary: "Build a foothold in San Palmera on your own terms.",
    rewardCents: 10_000,
    paths: [
      {
        id: "independent-start",
        label: "Independent start",
        requirements: [
          earned(100_000),
          { kind: "transport_or_property" },
          contacts(3),
        ],
      },
      {
        id: "faction-introduction",
        label: "Faction introduction",
        requirements: [rank("associate"), contacts(2)],
      },
    ],
  },
  {
    id: "chapter.first-dollar",
    chapter: 2,
    title: "First Dollar",
    summary: "Establish a dependable source of income.",
    rewardCents: 10_000,
    paths: [
      {
        id: "steady-work",
        label: "Steady work",
        requirements: [{ kind: "completed_jobs", count: 3 }],
      },
      {
        id: "merchant-route",
        label: "Merchant route",
        requirements: [
          { kind: "active_business_revenue", amountCents: 20_000 },
        ],
      },
      {
        id: "faction-career",
        label: "Faction career",
        requirements: [rank("soldier")],
      },
    ],
  },
  {
    id: "chapter.connections",
    chapter: 3,
    title: "Connections",
    summary: "Turn useful contacts into a durable network.",
    rewardCents: 10_000,
    paths: [
      {
        id: "city-network",
        label: "City network",
        requirements: [contacts(4)],
      },
      {
        id: "crew-network",
        label: "Build a crew",
        requirements: [employees(2)],
      },
      {
        id: "faction-network",
        label: "Faction network",
        requirements: [
          rank("member"),
          { kind: "organization_members", count: 3 },
        ],
      },
    ],
  },
  {
    id: "chapter.making-a-name",
    chapter: 4,
    title: "Making a Name",
    summary: "Earn recognition through work, business or standing.",
    rewardCents: 10_000,
    paths: [
      {
        id: "public-recognition",
        label: "Public recognition",
        requirements: [{ kind: "street_reputation", minimum: 15 }],
      },
      {
        id: "faction-standing",
        label: "Faction standing",
        requirements: [rank("captain")],
      },
      {
        id: "local-commerce",
        label: "Local commerce",
        requirements: [businessCount(2)],
      },
    ],
  },
  {
    id: "chapter.under-pressure",
    chapter: 5,
    title: "Under Pressure",
    summary: "Show resilience without requiring a crisis or criminal choice.",
    rewardCents: 10_000,
    paths: [
      {
        id: "steady-recovery",
        label: "Keep a stable operation",
        requirements: [
          { kind: "active_business_revenue", amountCents: 50_000 },
          earned(250_000),
        ],
      },
      {
        id: "faction-resilience",
        label: "Faction support",
        requirements: [rank("soldier")],
      },
      {
        id: "diversified-work",
        label: "Diversify your work",
        requirements: [businessCount(1), employees(1), contacts(3)],
      },
    ],
  },
  {
    id: "chapter.power-and-money",
    chapter: 6,
    title: "Power and Money",
    summary: "Grow an operation or earn delegated authority.",
    rewardCents: 10_000,
    paths: [
      {
        id: "managed-growth",
        label: "Managed growth",
        requirements: [{ kind: "managed_businesses", count: 1 }],
      },
      {
        id: "portfolio",
        label: "Business portfolio",
        requirements: [businessCount(3)],
      },
      {
        id: "faction-leadership",
        label: "Faction leadership",
        requirements: [rank("underboss")],
      },
    ],
  },
  {
    id: "chapter.seat-at-table",
    chapter: 7,
    title: "A Seat at the Table",
    summary: "Become a major commercial or organisational presence.",
    rewardCents: 10_000,
    paths: [
      {
        id: "district-influence",
        label: "District influence",
        requirements: [{ kind: "district_share", minimumPercent: 25 }],
      },
      {
        id: "faction-council",
        label: "Faction council",
        requirements: [rank("lieutenant")],
      },
      {
        id: "commercial-network",
        label: "Commercial network",
        requirements: [businessCount(3), employees(2)],
      },
    ],
  },
  {
    id: "chapter.king-of-san-palmera",
    chapter: 8,
    title: "King of San Palmera",
    summary: "Sustain district leadership or reach the top of an organisation.",
    rewardCents: 10_000,
    paths: [
      {
        id: "sustained-influence",
        label: "Sustained district influence",
        requirements: [
          { kind: "sustained_district_share", minimumPercent: 40, days: 30 },
        ],
      },
      {
        id: "organisation-leadership",
        label: "Organisation leadership",
        requirements: [rank("boss")],
      },
    ],
  },
  {
    id: "chapter.legacy",
    chapter: 9,
    title: "Legacy",
    summary: "The campaign is complete. San Palmera remains open for play.",
    rewardCents: 10_000,
    paths: [
      {
        id: "open-sandbox",
        label: "Continue the sandbox",
        requirements: [
          {
            kind: "objective_complete",
            objectiveId: "chapter.king-of-san-palmera",
          },
        ],
      },
    ],
  },
];

export type AchievementDefinition = {
  id: string;
  title: string;
  description: string;
  predicate: CampaignPredicate;
};

export const ACHIEVEMENT_DEFINITIONS: readonly AchievementDefinition[] = [
  {
    id: "achievement.first-paycheck",
    title: "First Paycheck",
    description: "Complete paid work.",
    predicate: { kind: "completed_jobs", count: 1 },
  },
  {
    id: "achievement.first-employee",
    title: "First Employee",
    description: "Bring an employee onto your crew.",
    predicate: employees(1),
  },
  {
    id: "achievement.first-business",
    title: "Open for Business",
    description: "Establish a business.",
    predicate: businessCount(1),
  },
  {
    id: "achievement.faction-member",
    title: "A Seat in the Room",
    description: "Join an organisation.",
    predicate: rank("associate"),
  },
  {
    id: "achievement.district-specialist",
    title: "District Specialist",
    description: "Reach 40% influence in a district.",
    predicate: { kind: "district_share", minimumPercent: 40 },
  },
  {
    id: "achievement.long-haul",
    title: "Long Haul",
    description: "Spend 365 game days in San Palmera.",
    predicate: { kind: "elapsed_days", days: 365 },
  },
];

export type ContactArcPredicate =
  | { kind: "contact"; contactId: string }
  | { kind: "completed_job"; jobId: string }
  | { kind: "owns_vehicle" }
  | { kind: "completed_supply_run" }
  | { kind: "active_business_revenue" };

export type ContactArcStep = {
  id: string;
  title: string;
  predicate: ContactArcPredicate;
};

export type ContactArcDefinition = {
  id: string;
  contactId: string;
  title: string;
  steps: readonly ContactArcStep[];
};

export const CONTACT_ARCS: readonly ContactArcDefinition[] = [
  {
    id: "arc.eddie",
    contactId: "contact.eddie-mechanic",
    title: "Eddie's Garage",
    steps: [
      {
        id: "meet-eddie",
        title: "Meet Eddie",
        predicate: { kind: "contact", contactId: "contact.eddie-mechanic" },
      },
      {
        id: "garage-shift",
        title: "Finish a garage shift",
        predicate: { kind: "completed_job", jobId: "job.garage-help" },
      },
      {
        id: "get-moving",
        title: "Acquire transport",
        predicate: { kind: "owns_vehicle" },
      },
    ],
  },
  {
    id: "arc.marta",
    contactId: "contact.marta-dispatcher",
    title: "Marta's Dispatch Board",
    steps: [
      {
        id: "meet-marta",
        title: "Meet Marta",
        predicate: { kind: "contact", contactId: "contact.marta-dispatcher" },
      },
      {
        id: "dock-shift",
        title: "Complete a dock shift",
        predicate: { kind: "completed_job", jobId: "job.dock-shift" },
      },
      {
        id: "move-supplies",
        title: "Complete a supply delivery",
        predicate: { kind: "completed_supply_run" },
      },
    ],
  },
  {
    id: "arc.rosa",
    contactId: "contact.rosa-manager",
    title: "Rosa's Night Shift",
    steps: [
      {
        id: "meet-rosa",
        title: "Meet Rosa",
        predicate: { kind: "contact", contactId: "contact.rosa-manager" },
      },
      {
        id: "nightclub-shift",
        title: "Finish a nightclub shift",
        predicate: { kind: "completed_job", jobId: "job.nightclub-shift" },
      },
      {
        id: "run-a-venue",
        title: "Run a profitable venue",
        predicate: { kind: "active_business_revenue" },
      },
    ],
  },
  {
    id: "arc.caleb",
    contactId: "contact.caleb-vendor",
    title: "Caleb's Market Route",
    steps: [
      {
        id: "meet-caleb",
        title: "Meet Caleb",
        predicate: { kind: "contact", contactId: "contact.caleb-vendor" },
      },
      {
        id: "shop-shift",
        title: "Complete a shop shift",
        predicate: { kind: "completed_job", jobId: "job.shop-assistant" },
      },
      {
        id: "open-shop",
        title: "Operate a business",
        predicate: { kind: "active_business_revenue" },
      },
    ],
  },
];

export const CAMPAIGN_REVIEW_INTERVAL_MINUTES = 1_440;
export const INFLUENCE_SUSTAIN_SHARE_PERCENT = 40;
export const INFLUENCE_SUSTAIN_DAYS = 30;
export const CAMPAIGN_BUSINESS_VALUE_ESTIMATE_CENTS = 2_500_000;
export const CAMPAIGN_ESTIMATED_WEALTH_BANDS = [
  { maximumCents: 5_000_000, label: "Modest" },
  { maximumCents: 25_000_000, label: "Growing" },
  { maximumCents: 100_000_000, label: "Established" },
  { maximumCents: Number.MAX_SAFE_INTEGER, label: "Major" },
] as const;

export function validateCampaignContent(): string[] {
  const errors: string[] = [];
  const objectiveIds = new Set<string>();
  const chapters = new Set<number>();
  for (const objective of CAMPAIGN_OBJECTIVES) {
    if (
      objectiveIds.has(objective.id) ||
      !Number.isSafeInteger(objective.rewardCents) ||
      objective.rewardCents < 0 ||
      objective.paths.length === 0 ||
      !Number.isSafeInteger(objective.chapter) ||
      objective.chapter < 1 ||
      objective.chapter > 9 ||
      chapters.has(objective.chapter)
    )
      errors.push(`Invalid campaign objective ${objective.id}.`);
    objectiveIds.add(objective.id);
    chapters.add(objective.chapter);
    const pathIds = new Set<string>();
    for (const path of objective.paths) {
      if (
        pathIds.has(path.id) ||
        path.requirements.length === 0 ||
        path.requirements.some(
          (predicate) => !validCampaignPredicate(predicate),
        )
      )
        errors.push(`Invalid campaign path ${objective.id}/${path.id}.`);
      pathIds.add(path.id);
    }
  }
  if (
    CAMPAIGN_OBJECTIVES.length !== 9 ||
    [...chapters]
      .sort((a, b) => a - b)
      .some((chapter, index) => chapter !== index + 1)
  )
    errors.push("Campaign chapters must cover I through IX exactly once.");
  const achievementIds = new Set<string>();
  for (const achievement of ACHIEVEMENT_DEFINITIONS) {
    if (
      achievementIds.has(achievement.id) ||
      !validCampaignPredicate(achievement.predicate)
    )
      errors.push(`Duplicate achievement ${achievement.id}.`);
    achievementIds.add(achievement.id);
  }
  const validBandValues = CAMPAIGN_ESTIMATED_WEALTH_BANDS.map(
    (band) => band.maximumCents,
  );
  if (
    validBandValues.some(
      (value, index) =>
        !Number.isSafeInteger(value) ||
        value <= 0 ||
        (index > 0 && value <= validBandValues[index - 1]!),
    )
  )
    errors.push("Estimated wealth bands must use increasing safe-cent bounds.");
  const arcIds = new Set<string>();
  for (const arc of CONTACT_ARCS) {
    if (
      arcIds.has(arc.id) ||
      arc.steps.length === 0 ||
      !CONTACT_DEFINITIONS.some((contact) => contact.id === arc.contactId)
    )
      errors.push(`Invalid contact arc ${arc.id}.`);
    arcIds.add(arc.id);
    if (new Set(arc.steps.map((step) => step.id)).size !== arc.steps.length)
      errors.push(`Duplicate step in contact arc ${arc.id}.`);
    for (const step of arc.steps) {
      if (step.predicate.kind === "contact") {
        const contactId = step.predicate.contactId;
        if (!CONTACT_DEFINITIONS.some((contact) => contact.id === contactId))
          errors.push(`Unknown contact in arc ${arc.id}/${step.id}.`);
      }
      if (step.predicate.kind === "completed_job") {
        const jobId = step.predicate.jobId;
        if (!JOB_DEFINITIONS.some((job) => job.id === jobId))
          errors.push(`Unknown job in arc ${arc.id}/${step.id}.`);
      }
    }
  }
  return errors;
}

function validCampaignPredicate(predicate: CampaignPredicate): boolean {
  const positiveInteger = (value: number) =>
    Number.isSafeInteger(value) && value > 0;
  switch (predicate.kind) {
    case "lifetime_income":
    case "active_business_revenue":
      return (
        Number.isSafeInteger(predicate.amountCents) &&
        predicate.amountCents >= 0
      );
    case "contact_count":
    case "completed_jobs":
    case "organization_members":
    case "active_employees":
    case "active_businesses":
    case "managed_businesses":
    case "profitable_businesses":
      return positiveInteger(predicate.count);
    case "elapsed_days":
      return positiveInteger(predicate.days);
    case "street_reputation":
      return (
        Number.isSafeInteger(predicate.minimum) &&
        predicate.minimum >= 0 &&
        predicate.minimum <= 100
      );
    case "district_share":
      return (
        Number.isSafeInteger(predicate.minimumPercent) &&
        predicate.minimumPercent >= 1 &&
        predicate.minimumPercent <= 100
      );
    case "sustained_district_share":
      return (
        Number.isSafeInteger(predicate.minimumPercent) &&
        predicate.minimumPercent >= 1 &&
        predicate.minimumPercent <= 100 &&
        positiveInteger(predicate.days) &&
        predicate.days <= INFLUENCE_SUSTAIN_DAYS
      );
    case "membership_rank":
      return [
        "associate",
        "member",
        "soldier",
        "captain",
        "lieutenant",
        "underboss",
        "boss",
      ].includes(predicate.minimum);
    case "objective_complete":
      return CAMPAIGN_OBJECTIVES.some(
        (objective) => objective.id === predicate.objectiveId,
      );
    case "transport_or_property":
      return true;
  }
}
