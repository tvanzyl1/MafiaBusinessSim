import { PROPERTY_DEFINITIONS } from "./city";

export const TERRITORY_UPDATE_INTERVAL_MINUTES = 1_440;
export const MINOR_FACTION_EMERGENCE_INTERVAL_MINUTES = 30 * 1_440;
export const MINOR_FACTION_EMERGENCE_CHANCE_BPS = 3_500;
export const MAX_MINOR_FACTIONS = 3;
export const MINOR_FACTION_STARTING_CAPITAL_CENTS = 500_000;
export const MINOR_FACTION_DAILY_UPKEEP_CENTS = 1_500;
export const MINOR_FACTION_COLLAPSE_BALANCE_CENTS = 0;
export const DISTRICT_INFLUENCE_DAILY_DECAY_BPS = 9_900;
export const DISTRICT_DOMINANCE_SHARE_PERCENT = 50;
export const DISTRICT_DOMINANCE_LEAD_PERCENT = 10;
export const DISTRICT_CONTESTED_SHARE_PERCENT = 20;
export const DISTRICT_POPULATION_INITIAL_UNITS = 10_000;
export const DISTRICT_POPULATION_CAP_UNITS = 250_000;
export const DEVELOPMENT_BUILD_MINUTES = 7 * 1_440;
export const DEVELOPMENT_POPULATION_UNITS = 2_500;
export const DEVELOPMENT_BUILD_COST_CENTS_BY_PROPERTY: Readonly<
  Record<string, number>
> = {
  "property.southside-development-lot": 300_000,
  "property.west-end-development-lot": 425_000,
  "property.old-town-yard-lot": 550_000,
};

export const MINOR_FACTION_DEFINITIONS = [
  {
    id: "organization.minor.sable-street",
    name: "Sable Street Union",
    districtId: "district.southside",
  },
  {
    id: "organization.minor.calle-sol",
    name: "Calle Sol Mutuals",
    districtId: "district.old-town",
  },
  {
    id: "organization.minor.harbor-lanterns",
    name: "Harbor Lanterns",
    districtId: "district.port-district",
  },
] as const;

export const INITIAL_FACTION_RELATIONSHIPS = [
  ["organization.moretti-family", "organization.vipers", -35],
  ["organization.moretti-family", "organization.black-palm-syndicate", 25],
  ["organization.moretti-family", "organization.dockside-kings", 15],
  ["organization.vipers", "organization.black-palm-syndicate", -20],
  ["organization.vipers", "organization.dockside-kings", -45],
  ["organization.black-palm-syndicate", "organization.dockside-kings", 35],
] as const;

export function isPredefinedDevelopmentSite(propertyId: string): boolean {
  return (
    Object.hasOwn(DEVELOPMENT_BUILD_COST_CENTS_BY_PROPERTY, propertyId) &&
    PROPERTY_DEFINITIONS.some(
      (property) =>
        property.id === propertyId &&
        property.propertyTypeId === "property-type.development-site",
    )
  );
}

export function validateTerritoryContent(): string[] {
  const ids = new Set<string>();
  const names = new Set<string>();
  const errors: string[] = [];
  for (const definition of MINOR_FACTION_DEFINITIONS) {
    if (
      ids.has(definition.id) ||
      names.has(definition.name) ||
      !definition.id.startsWith("organization.minor.") ||
      !definition.name.trim()
    )
      errors.push(`Minor faction definition ${definition.id} is invalid.`);
    ids.add(definition.id);
    names.add(definition.name);
  }
  const sites = Object.keys(DEVELOPMENT_BUILD_COST_CENTS_BY_PROPERTY);
  if (
    sites.length !== 3 ||
    sites.some(
      (id) =>
        !isPredefinedDevelopmentSite(id) ||
        !Number.isSafeInteger(DEVELOPMENT_BUILD_COST_CENTS_BY_PROPERTY[id]) ||
        DEVELOPMENT_BUILD_COST_CENTS_BY_PROPERTY[id]! <= 0,
    )
  )
    errors.push("Development sites must be finite, predefined and costed.");
  return errors;
}
