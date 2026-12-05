export type BusinessDefinition = {
  id: string;
  name: string;
  category: "retail" | "service";
  requiredPropertyTypeIds: readonly string[];
  fitOutCostCents: number;
  openingHour: number;
  closingHour: number;
  customersPerHour: number;
  pricePerCustomerCents: number;
  resourceId: string;
  resourceName: string;
  unitsPerCustomer: number;
  supplyOrderUnits: number;
  supplyUnitCostCents: number;
  hourlyOperatingCostCents: number;
  demandPerDistrictHour: number;
  upgradeCostCents: number;
  upgradeCapacityPerLevel: number;
};

export const BUSINESS_DEFINITIONS: readonly BusinessDefinition[] = [
  {
    id: "business.trading-stall",
    name: "Trading Stall",
    category: "retail",
    requiredPropertyTypeIds: ["property-type.retail"],
    fitOutCostCents: 50_000,
    openingHour: 9,
    closingHour: 17,
    customersPerHour: 8,
    pricePerCustomerCents: 650,
    resourceId: "resource.general-merchandise",
    resourceName: "General merchandise",
    unitsPerCustomer: 1,
    supplyOrderUnits: 20,
    supplyUnitCostCents: 200,
    hourlyOperatingCostCents: 100,
    demandPerDistrictHour: 12,
    upgradeCostCents: 25_000,
    upgradeCapacityPerLevel: 4,
  },
  {
    id: "business.laundromat",
    name: "Laundromat",
    category: "service",
    requiredPropertyTypeIds: [
      "property-type.retail",
      "property-type.commercial",
    ],
    fitOutCostCents: 150_000,
    openingHour: 8,
    closingHour: 20,
    customersPerHour: 6,
    pricePerCustomerCents: 900,
    resourceId: "resource.laundry-supplies",
    resourceName: "Laundry supplies",
    unitsPerCustomer: 1,
    supplyOrderUnits: 24,
    supplyUnitCostCents: 250,
    hourlyOperatingCostCents: 250,
    demandPerDistrictHour: 10,
    upgradeCostCents: 75_000,
    upgradeCapacityPerLevel: 3,
  },
  {
    id: "business.pawn-shop",
    name: "Pawn Shop",
    category: "retail",
    requiredPropertyTypeIds: [
      "property-type.retail",
      "property-type.commercial",
    ],
    fitOutCostCents: 350_000,
    openingHour: 10,
    closingHour: 18,
    customersPerHour: 5,
    pricePerCustomerCents: 2_500,
    resourceId: "resource.second-hand-goods",
    resourceName: "Second-hand goods",
    unitsPerCustomer: 1,
    supplyOrderUnits: 12,
    supplyUnitCostCents: 1_000,
    hourlyOperatingCostCents: 400,
    demandPerDistrictHour: 7,
    upgradeCostCents: 175_000,
    upgradeCapacityPerLevel: 2,
  },
  {
    id: "business.garage",
    name: "Garage",
    category: "service",
    requiredPropertyTypeIds: ["property-type.commercial"],
    fitOutCostCents: 250_000,
    openingHour: 8,
    closingHour: 18,
    customersPerHour: 5,
    pricePerCustomerCents: 2_400,
    resourceId: "resource.vehicle-parts",
    resourceName: "Vehicle parts",
    unitsPerCustomer: 1,
    supplyOrderUnits: 12,
    supplyUnitCostCents: 850,
    hourlyOperatingCostCents: 350,
    demandPerDistrictHour: 8,
    upgradeCostCents: 125_000,
    upgradeCapacityPerLevel: 2,
  },
  {
    id: "business.bar",
    name: "Neighborhood Bar",
    category: "service",
    requiredPropertyTypeIds: ["property-type.commercial"],
    fitOutCostCents: 750_000,
    openingHour: 18,
    closingHour: 4,
    customersPerHour: 12,
    pricePerCustomerCents: 1_200,
    resourceId: "resource.beverages",
    resourceName: "Beverages",
    unitsPerCustomer: 1,
    supplyOrderUnits: 24,
    supplyUnitCostCents: 300,
    hourlyOperatingCostCents: 550,
    demandPerDistrictHour: 18,
    upgradeCostCents: 250_000,
    upgradeCapacityPerLevel: 3,
  },
];

export const BUSINESS_DEMAND_BPS_BY_DISTRICT: Readonly<Record<string, number>> =
  {
    "district.southside": 10_000,
    "district.west-end": 11_000,
    "district.old-town": 12_000,
    "district.downtown": 13_000,
    "district.little-havana": 12_000,
    "district.industrial-park": 8_000,
    "district.port-district": 8_000,
    "district.airport-district": 10_000,
    "district.ocean-drive": 12_000,
    "district.north-beach": 11_000,
    "district.north-heights": 9_000,
    "district.marina": 9_000,
  };

export const BUSINESS_MAX_UPGRADE_LEVEL = 3;
export const BUSINESS_EQUIPMENT_RESIDUAL_BPS = 5_000;

export function validateBusinessContent(): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const definition of BUSINESS_DEFINITIONS) {
    if (ids.has(definition.id))
      errors.push(`Duplicate business ${definition.id}.`);
    ids.add(definition.id);
    if (
      !definition.id.trim() ||
      !definition.name.trim() ||
      !definition.requiredPropertyTypeIds.length ||
      definition.requiredPropertyTypeIds.some(
        (propertyTypeId) =>
          !PROPERTY_TYPE_DEFINITIONS.some(
            (entry) => entry.id === propertyTypeId,
          ),
      ) ||
      !Number.isSafeInteger(definition.fitOutCostCents) ||
      definition.fitOutCostCents <= 0 ||
      !Number.isSafeInteger(definition.openingHour) ||
      definition.openingHour < 0 ||
      definition.openingHour > 23 ||
      !Number.isSafeInteger(definition.closingHour) ||
      definition.closingHour < 1 ||
      definition.closingHour > 24 ||
      definition.openingHour === definition.closingHour ||
      !Number.isSafeInteger(definition.customersPerHour) ||
      definition.customersPerHour <= 0 ||
      !Number.isSafeInteger(definition.pricePerCustomerCents) ||
      definition.pricePerCustomerCents <= 0 ||
      !Number.isSafeInteger(definition.unitsPerCustomer) ||
      definition.unitsPerCustomer <= 0 ||
      !Number.isSafeInteger(definition.supplyOrderUnits) ||
      definition.supplyOrderUnits <= 0 ||
      !Number.isSafeInteger(definition.supplyUnitCostCents) ||
      definition.supplyUnitCostCents <= 0 ||
      !definition.resourceId.trim() ||
      !definition.resourceName.trim() ||
      !Number.isSafeInteger(definition.hourlyOperatingCostCents) ||
      definition.hourlyOperatingCostCents <= 0 ||
      !Number.isSafeInteger(definition.demandPerDistrictHour) ||
      definition.demandPerDistrictHour <= 0 ||
      !Number.isSafeInteger(definition.upgradeCostCents) ||
      definition.upgradeCostCents <= 0 ||
      !Number.isSafeInteger(definition.upgradeCapacityPerLevel) ||
      definition.upgradeCapacityPerLevel <= 0
    )
      errors.push(`Business ${definition.id} has invalid configuration.`);
  }
  for (const district of DISTRICT_DEFINITIONS) {
    const demandFactor = BUSINESS_DEMAND_BPS_BY_DISTRICT[district.id];
    if (
      !Number.isSafeInteger(demandFactor) ||
      demandFactor! < 1_000 ||
      demandFactor! > 30_000
    )
      errors.push(
        `District ${district.id} has invalid business demand tuning.`,
      );
  }
  return errors;
}
import { DISTRICT_DEFINITIONS, PROPERTY_TYPE_DEFINITIONS } from "./city";
