export type ContactDefinition = {
  id: string;
  namePool: string[];
  role: string;
};

export type JobDefinition = {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
  rewardCents: number;
  requirementContactIds: string[];
  minimumCargoCapacityUnits: number;
  unlockContactId?: string;
  guaranteedFallback?: boolean;
};

export type VehicleDefinition = {
  id: string;
  name: string;
  description: string;
  purchasePriceCents: number;
  cargoCapacityUnits: number;
  upgrade?: { costCents: number; additionalCargoUnits: number };
};

export const CONTACT_DEFINITIONS: readonly ContactDefinition[] = [
  { id: "contact.eddie-mechanic", namePool: ["Eddie"], role: "Mechanic" },
  {
    id: "contact.marta-dispatcher",
    namePool: ["Marta Ruiz", "Tomas Alvarez", "June Park"],
    role: "Dock dispatcher",
  },
  {
    id: "contact.rosa-manager",
    namePool: ["Rosa Vega", "Nina Flores", "Lena Ortiz"],
    role: "Nightclub manager",
  },
  {
    id: "contact.caleb-vendor",
    namePool: ["Caleb Brooks", "Darnell Price", "Victor Lane"],
    role: "Market vendor",
  },
  {
    id: "contact.june-loan-officer",
    namePool: ["June Park"],
    role: "Community bank loan officer",
  },
  {
    id: "contact.frankie-parts-supplier",
    namePool: ["Frankie Bell"],
    role: "Garage parts supplier",
  },
];

export const JOB_DEFINITIONS: readonly JobDefinition[] = [
  {
    id: "job.wash-vehicles",
    name: "Wash vehicles",
    description: "Clean a small row of cars behind the garage.",
    durationMinutes: 15,
    rewardCents: 2_500,
    requirementContactIds: [],
    minimumCargoCapacityUnits: 0,
    guaranteedFallback: true,
  },
  {
    id: "job.deliver-documents",
    name: "Deliver documents",
    description: "Make a short, ordinary office delivery.",
    durationMinutes: 30,
    rewardCents: 6_500,
    requirementContactIds: [],
    minimumCargoCapacityUnits: 0,
    unlockContactId: "contact.marta-dispatcher",
  },
  {
    id: "job.shop-assistant",
    name: "Shop assistant",
    description: "Cover a busy counter for the afternoon.",
    durationMinutes: 45,
    rewardCents: 7_000,
    requirementContactIds: [],
    minimumCargoCapacityUnits: 0,
    unlockContactId: "contact.caleb-vendor",
  },
  {
    id: "job.garage-help",
    name: "Garage help",
    description: "Help Eddie prepare customer vehicles.",
    durationMinutes: 60,
    rewardCents: 11_000,
    requirementContactIds: ["contact.eddie-mechanic"],
    minimumCargoCapacityUnits: 0,
    unlockContactId: "contact.marta-dispatcher",
  },
  {
    id: "job.dock-shift",
    name: "Dock shift",
    description: "Take a scheduled shift with a local freight crew.",
    durationMinutes: 120,
    rewardCents: 22_000,
    requirementContactIds: ["contact.marta-dispatcher"],
    minimumCargoCapacityUnits: 0,
    unlockContactId: "contact.rosa-manager",
  },
  {
    id: "job.nightclub-shift",
    name: "Nightclub shift",
    description: "Help Rosa with a late-evening venue shift.",
    durationMinutes: 180,
    rewardCents: 30_000,
    requirementContactIds: ["contact.rosa-manager"],
    minimumCargoCapacityUnits: 0,
  },
  {
    id: "job.transport-goods",
    name: "Transport goods",
    description: "Move a small, declared commercial shipment.",
    durationMinutes: 60,
    rewardCents: 25_000,
    requirementContactIds: ["contact.marta-dispatcher"],
    minimumCargoCapacityUnits: 1,
  },
  {
    id: "job.bank-records-clerk",
    name: "Bank records clerk",
    description: "Sort a routine stack of local branch paperwork.",
    durationMinutes: 90,
    rewardCents: 14_000,
    requirementContactIds: [],
    minimumCargoCapacityUnits: 0,
    unlockContactId: "contact.june-loan-officer",
  },
  {
    id: "job.parts-counter-shift",
    name: "Parts counter shift",
    description: "Help a neighborhood supplier prepare a shop order.",
    durationMinutes: 75,
    rewardCents: 12_000,
    requirementContactIds: [],
    minimumCargoCapacityUnits: 0,
    unlockContactId: "contact.frankie-parts-supplier",
  },
];

export const VEHICLE_DEFINITIONS: readonly VehicleDefinition[] = [
  {
    id: "vehicle.bicycle",
    name: "Bicycle",
    description: "Low-cost transport for small parcels.",
    purchasePriceCents: 15_000,
    cargoCapacityUnits: 1,
  },
  {
    id: "vehicle.used-sedan",
    name: "Used sedan",
    description: "A reliable everyday car with room for a few boxes.",
    purchasePriceCents: 120_000,
    cargoCapacityUnits: 4,
  },
  {
    id: "vehicle.panel-van",
    name: "Panel van",
    description: "More cargo room at a much higher price.",
    purchasePriceCents: 450_000,
    cargoCapacityUnits: 8,
  },
  {
    id: "vehicle.box-truck",
    name: "Box truck",
    description: "A larger commercial vehicle for substantial freight loads.",
    purchasePriceCents: 1_500_000,
    cargoCapacityUnits: 16,
    upgrade: { costCents: 300_000, additionalCargoUnits: 4 },
  },
];

export const HOUSING_DEFINITIONS = {
  "housing.southside-apartment": {
    name: "Southside apartment",
    dailyRentCents: 4_000,
    dailyLivingCents: 1_000,
  },
  "housing.motel": {
    name: "Southside motel",
    dailyRentCents: 2_500,
    dailyLivingCents: 1_000,
  },
} as const;

export const STARTING_CASH_DOLLARS = {
  casual: 500,
  standard: 250,
  ruthless: 150,
  hardcore: 100,
} as const;

export const EXPENSE_MULTIPLIER_BPS = {
  casual: 8_500,
  standard: 10_000,
  ruthless: 11_500,
  hardcore: 12_500,
} as const;

export const DAILY_OFFER_ROTATION_MINUTES = 1_440;
export const ROTATING_OFFER_COUNT = 3;

export function validatePersonalContent(): string[] {
  const errors: string[] = [];
  const contacts = new Set<string>();
  for (const contact of CONTACT_DEFINITIONS) {
    if (contacts.has(contact.id))
      errors.push(`Duplicate contact ID ${contact.id}.`);
    contacts.add(contact.id);
    if (
      !contact.namePool.length ||
      contact.namePool.some((name) => !name.trim())
    )
      errors.push(`Contact ${contact.id} has no usable names.`);
  }
  const jobs = new Set<string>();
  for (const definition of JOB_DEFINITIONS) {
    if (jobs.has(definition.id))
      errors.push(`Duplicate job ID ${definition.id}.`);
    jobs.add(definition.id);
    if (
      !Number.isSafeInteger(definition.durationMinutes) ||
      definition.durationMinutes < 1
    )
      errors.push(`Job ${definition.id} has an invalid duration.`);
    if (
      !Number.isSafeInteger(definition.rewardCents) ||
      definition.rewardCents < 1
    )
      errors.push(`Job ${definition.id} has an invalid reward.`);
    if (definition.unlockContactId && !contacts.has(definition.unlockContactId))
      errors.push(`Job ${definition.id} unlocks an unknown contact.`);
    if (definition.requirementContactIds.some((id) => !contacts.has(id)))
      errors.push(`Job ${definition.id} requires an unknown contact.`);
  }
  const vehicles = new Set<string>();
  for (const definition of VEHICLE_DEFINITIONS) {
    if (vehicles.has(definition.id))
      errors.push(`Duplicate vehicle ID ${definition.id}.`);
    vehicles.add(definition.id);
    if (
      !Number.isSafeInteger(definition.purchasePriceCents) ||
      definition.purchasePriceCents < 1
    )
      errors.push(`Vehicle ${definition.id} has an invalid price.`);
    if (
      !Number.isSafeInteger(definition.cargoCapacityUnits) ||
      definition.cargoCapacityUnits < 1 ||
      (definition.upgrade !== undefined &&
        (!Number.isSafeInteger(definition.upgrade.costCents) ||
          definition.upgrade.costCents <= 0 ||
          !Number.isSafeInteger(definition.upgrade.additionalCargoUnits) ||
          definition.upgrade.additionalCargoUnits <= 0))
    )
      errors.push(`Vehicle ${definition.id} has an invalid cargo capacity.`);
  }
  return errors;
}
