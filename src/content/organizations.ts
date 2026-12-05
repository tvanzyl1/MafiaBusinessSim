export type OrganizationDefinition = {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  leaderPersonId: string;
  leaderName: string;
  secondPersonId: string;
  secondName: string;
  basePropertyId: string;
};

export const ORGANIZATION_DEFINITIONS: readonly OrganizationDefinition[] = [
  {
    id: "faction.moretti-family",
    organizationId: "organization.moretti-family",
    name: "Moretti Family",
    description:
      "An established family with a careful, traditional public face.",
    leaderPersonId: "person.moretti.vito",
    leaderName: "Vito Moretti",
    secondPersonId: "person.moretti.carlo",
    secondName: "Carlo Bellini",
    basePropertyId: "property.old-town-courtyard",
  },
  {
    id: "faction.vipers",
    organizationId: "organization.vipers",
    name: "Vipers",
    description:
      "An ambitious neighborhood crew building a name in San Palmera.",
    leaderPersonId: "person.vipers.rosa",
    leaderName: "Rosa Vega",
    secondPersonId: "person.vipers.frankie",
    secondName: "Frankie Ruiz",
    basePropertyId: "property.north-heights-estate",
  },
  {
    id: "faction.black-palm-syndicate",
    organizationId: "organization.black-palm-syndicate",
    name: "Black Palm Syndicate",
    description:
      "A commercial network whose members value steady arrangements.",
    leaderPersonId: "person.black-palm.ines",
    leaderName: "Ines Calderon",
    secondPersonId: "person.black-palm.marco",
    secondName: "Marco Silva",
    basePropertyId: "property.downtown-office-suite",
  },
  {
    id: "faction.dockside-kings",
    organizationId: "organization.dockside-kings",
    name: "Dockside Kings",
    description:
      "A logistics-focused group with long-standing port connections.",
    leaderPersonId: "person.dockside.jorge",
    leaderName: "Jorge Alvarez",
    secondPersonId: "person.dockside.lenny",
    secondName: "Lenny Brooks",
    basePropertyId: "property.port-freight-warehouse",
  },
];

export const ORGANIZATION_FOUNDING_REQUIREMENTS = {
  minimumAvailableCashCents: 500_000,
  minimumStreetReputation: 15,
  minimumRecruitCount: 1,
  maximumPlayerFoundedOrganizations: 5,
} as const;

export const ORGANIZATION_RANKS = [
  "associate",
  "member",
  "soldier",
  "captain",
  "lieutenant",
  "underboss",
  "boss",
] as const;

export function validateOrganizationContent(): string[] {
  const ids = new Set<string>();
  const organizationIds = new Set<string>();
  const errors: string[] = [];
  for (const definition of ORGANIZATION_DEFINITIONS) {
    if (
      !definition.id.trim() ||
      !definition.organizationId.trim() ||
      !definition.name.trim() ||
      !definition.description.trim() ||
      !definition.leaderPersonId.trim() ||
      !definition.secondPersonId.trim() ||
      !definition.leaderName.trim() ||
      !definition.secondName.trim() ||
      ids.has(definition.id) ||
      organizationIds.has(definition.organizationId) ||
      definition.leaderPersonId === definition.secondPersonId
    ) {
      errors.push(`Organization definition ${definition.id} is invalid.`);
    }
    ids.add(definition.id);
    organizationIds.add(definition.organizationId);
  }
  return errors;
}
