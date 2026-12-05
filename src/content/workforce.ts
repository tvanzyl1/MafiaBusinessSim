import { BUSINESS_DEFINITIONS } from "./business";

export type EmployeeRole =
  | "worker"
  | "driver"
  | "security"
  | "supervisor"
  | "business_manager"
  | "division_manager";

export type EmployeeDefinition = {
  id: string;
  name: string;
  role: EmployeeRole;
  dailyWageCents: number;
};

export const EMPLOYEE_DEFINITIONS: readonly EmployeeDefinition[] = [
  {
    id: "employee.maria-ortiz",
    name: "Maria Ortiz",
    role: "worker",
    dailyWageCents: 2_500,
  },
  {
    id: "employee.gerald-price",
    name: "Gerald Price",
    role: "worker",
    dailyWageCents: 2_800,
  },
  {
    id: "employee.luis-carter",
    name: "Luis Carter",
    role: "driver",
    dailyWageCents: 3_500,
  },
  {
    id: "employee.toni-martin",
    name: "Toni Martin",
    role: "driver",
    dailyWageCents: 3_800,
  },
  {
    id: "employee.rosa-james",
    name: "Rosa James",
    role: "security",
    dailyWageCents: 3_000,
  },
  {
    id: "employee.darnell-cole",
    name: "Darnell Cole",
    role: "security",
    dailyWageCents: 3_200,
  },
  {
    id: "employee.elaine-warner",
    name: "Elaine Warner",
    role: "supervisor",
    dailyWageCents: 5_000,
  },
  {
    id: "employee.raymond-bishop",
    name: "Raymond Bishop",
    role: "business_manager",
    dailyWageCents: 7_500,
  },
  {
    id: "employee.nina-dawson",
    name: "Nina Dawson",
    role: "business_manager",
    dailyWageCents: 8_000,
  },
  {
    id: "employee.malcolm-reed",
    name: "Malcolm Reed",
    role: "division_manager",
    dailyWageCents: 12_000,
  },
];

export const WORKER_CUSTOMERS_PER_HOUR = 2;
export const BUSINESS_STORAGE_CAPACITY_UNITS: Readonly<Record<string, number>> =
  {
    "business.trading-stall": 100,
    "business.laundromat": 120,
    "business.pawn-shop": 80,
    "business.garage": 100,
    "business.bar": 150,
  };
export const SUPPLIER_STOCK_UNITS = 240;
export const OWN_DELIVERY_MINUTES = 240;
export const EXTERNAL_DELIVERY_MINUTES = 180;
export const OWN_DELIVERY_FEE_CENTS = 500;
export const EXTERNAL_DELIVERY_FEE_CENTS = 1_200;
export const DELIVERY_OUTCOME_WEIGHTS = {
  delivered: 8_000,
  partial: 1_000,
  delayed: 800,
  lost: 200,
} as const;
export const PARTIAL_DELIVERY_BPS = 5_000;
export const VEHICLE_MAINTENANCE_CENTS_PER_CONDITION_POINT = 100;
export const VEHICLE_CONDITION_LOSS_PER_RUN = 5;
export const MINIMUM_DELIVERY_VEHICLE_CONDITION = 25;

export function initialSupplierStock(): Record<string, number> {
  return Object.fromEntries(
    BUSINESS_DEFINITIONS.map((definition) => [
      definition.resourceId,
      SUPPLIER_STOCK_UNITS,
    ]),
  );
}

export function validateWorkforceContent(): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const employee of EMPLOYEE_DEFINITIONS) {
    if (
      ids.has(employee.id) ||
      !employee.id.trim() ||
      !employee.name.trim() ||
      ![
        "worker",
        "driver",
        "security",
        "supervisor",
        "business_manager",
        "division_manager",
      ].includes(employee.role) ||
      !Number.isSafeInteger(employee.dailyWageCents) ||
      employee.dailyWageCents <= 0
    )
      errors.push(
        `Employee definition ${employee.id} is invalid or duplicated.`,
      );
    ids.add(employee.id);
  }
  for (const definition of BUSINESS_DEFINITIONS) {
    const capacity = BUSINESS_STORAGE_CAPACITY_UNITS[definition.id];
    if (!Number.isSafeInteger(capacity) || capacity! < 1)
      errors.push(`Business ${definition.id} has invalid stock capacity.`);
  }
  const weights = Object.values(DELIVERY_OUTCOME_WEIGHTS);
  if (
    weights.some((weight) => !Number.isSafeInteger(weight) || weight < 0) ||
    weights.reduce((sum, weight) => sum + weight, 0) !== 10_000 ||
    !Number.isSafeInteger(OWN_DELIVERY_MINUTES) ||
    OWN_DELIVERY_MINUTES <= 0 ||
    !Number.isSafeInteger(EXTERNAL_DELIVERY_MINUTES) ||
    EXTERNAL_DELIVERY_MINUTES <= 0 ||
    !Number.isSafeInteger(OWN_DELIVERY_FEE_CENTS) ||
    OWN_DELIVERY_FEE_CENTS < 0 ||
    !Number.isSafeInteger(EXTERNAL_DELIVERY_FEE_CENTS) ||
    EXTERNAL_DELIVERY_FEE_CENTS < 0 ||
    !Number.isSafeInteger(PARTIAL_DELIVERY_BPS) ||
    PARTIAL_DELIVERY_BPS < 1 ||
    PARTIAL_DELIVERY_BPS >= 10_000
  )
    errors.push("Delivery and storage tuning is invalid.");
  return errors;
}
