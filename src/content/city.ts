export type DistrictDefinition = {
  id: string;
  name: string;
  row: number;
  column: number;
  adjacentDistrictIds: string[];
  initiallyAccessible: boolean;
  lockedReason?: string;
};

export type PropertyTypeDefinition = {
  id: string;
  name: string;
  description: string;
};

export type InitialTenantDefinition = {
  leaseId: string;
  tenantId: string;
  tenantName: string;
  dailyRentCents: number;
  termDays: number;
};

export type PropertyDefinition = {
  id: string;
  name: string;
  parcelId: string;
  districtId: string;
  propertyTypeId: string;
  purchasePriceCents: number;
  dailyRentCents: number;
  initialOwnerId: string;
  initialOwnerName: string;
  initiallyForSale: boolean;
  initiallyForLease: boolean;
  initialTenant?: InitialTenantDefinition;
};

export const DISTRICT_DEFINITIONS: readonly DistrictDefinition[] = [
  {
    id: "district.north-heights",
    name: "North Heights",
    row: 0,
    column: 0,
    adjacentDistrictIds: ["district.airport-district", "district.west-end"],
    initiallyAccessible: false,
    lockedReason: "Access opens with later city progression.",
  },
  {
    id: "district.airport-district",
    name: "Airport District",
    row: 0,
    column: 1,
    adjacentDistrictIds: [
      "district.north-heights",
      "district.industrial-park",
      "district.downtown",
    ],
    initiallyAccessible: false,
    lockedReason: "Access opens with later city progression.",
  },
  {
    id: "district.industrial-park",
    name: "Industrial Park",
    row: 0,
    column: 2,
    adjacentDistrictIds: [
      "district.airport-district",
      "district.north-beach",
      "district.little-havana",
    ],
    initiallyAccessible: false,
    lockedReason: "Access opens with later city progression.",
  },
  {
    id: "district.north-beach",
    name: "North Beach",
    row: 0,
    column: 3,
    adjacentDistrictIds: ["district.industrial-park", "district.ocean-drive"],
    initiallyAccessible: false,
    lockedReason: "Access opens with later city progression.",
  },
  {
    id: "district.west-end",
    name: "West End",
    row: 1,
    column: 0,
    adjacentDistrictIds: [
      "district.north-heights",
      "district.downtown",
      "district.southside",
    ],
    initiallyAccessible: true,
  },
  {
    id: "district.downtown",
    name: "Downtown",
    row: 1,
    column: 1,
    adjacentDistrictIds: [
      "district.airport-district",
      "district.west-end",
      "district.little-havana",
      "district.old-town",
    ],
    initiallyAccessible: false,
    lockedReason: "Access opens with later city progression.",
  },
  {
    id: "district.little-havana",
    name: "Little Havana",
    row: 1,
    column: 2,
    adjacentDistrictIds: [
      "district.industrial-park",
      "district.downtown",
      "district.ocean-drive",
      "district.port-district",
    ],
    initiallyAccessible: false,
    lockedReason: "Access opens with later city progression.",
  },
  {
    id: "district.ocean-drive",
    name: "Ocean Drive",
    row: 1,
    column: 3,
    adjacentDistrictIds: [
      "district.north-beach",
      "district.little-havana",
      "district.marina",
    ],
    initiallyAccessible: false,
    lockedReason: "Access opens with later city progression.",
  },
  {
    id: "district.southside",
    name: "Southside",
    row: 2,
    column: 0,
    adjacentDistrictIds: ["district.west-end", "district.old-town"],
    initiallyAccessible: true,
  },
  {
    id: "district.old-town",
    name: "Old Town",
    row: 2,
    column: 1,
    adjacentDistrictIds: [
      "district.downtown",
      "district.southside",
      "district.port-district",
    ],
    initiallyAccessible: true,
  },
  {
    id: "district.port-district",
    name: "Port District",
    row: 2,
    column: 2,
    adjacentDistrictIds: [
      "district.little-havana",
      "district.old-town",
      "district.marina",
    ],
    initiallyAccessible: false,
    lockedReason: "Access opens with later city progression.",
  },
  {
    id: "district.marina",
    name: "Marina",
    row: 2,
    column: 3,
    adjacentDistrictIds: ["district.ocean-drive", "district.port-district"],
    initiallyAccessible: false,
    lockedReason: "Access opens with later city progression.",
  },
];

export const PROPERTY_TYPE_DEFINITIONS: readonly PropertyTypeDefinition[] = [
  {
    id: "property-type.residential",
    name: "Residential",
    description: "Homes and apartments, separate from business premises.",
  },
  {
    id: "property-type.retail",
    name: "Retail",
    description: "Street-facing space suited to small shops and services.",
  },
  {
    id: "property-type.commercial",
    name: "Commercial",
    description: "Larger premises for offices and public venues.",
  },
  {
    id: "property-type.warehouse",
    name: "Warehouse",
    description: "Industrial floor space for storage and logistics.",
  },
  {
    id: "property-type.development-site",
    name: "Development Site",
    description:
      "A finite vacant parcel available for a permitted small commercial build.",
  },
];

const locked = {
  initiallyForSale: true,
  initiallyForLease: true,
};

export const PROPERTY_DEFINITIONS: readonly PropertyDefinition[] = [
  {
    id: "property.southside-market-stall",
    name: "Southside Market Stall",
    parcelId: "parcel.southside.01",
    districtId: "district.southside",
    propertyTypeId: "property-type.retail",
    purchasePriceCents: 650_000,
    dailyRentCents: 3_200,
    initialOwnerId: "owner.market",
    initialOwnerName: "Southside Property Exchange",
    ...locked,
  },
  {
    id: "property.southside-corner-flat",
    name: "Palm Court Flat",
    parcelId: "parcel.southside.02",
    districtId: "district.southside",
    propertyTypeId: "property-type.residential",
    purchasePriceCents: 525_000,
    dailyRentCents: 2_400,
    initialOwnerId: "owner.private",
    initialOwnerName: "Local Landlord",
    ...locked,
  },
  {
    id: "property.west-end-service-shop",
    name: "West End Service Shop",
    parcelId: "parcel.west-end.01",
    districtId: "district.west-end",
    propertyTypeId: "property-type.retail",
    purchasePriceCents: 850_000,
    dailyRentCents: 4_200,
    initialOwnerId: "owner.private",
    initialOwnerName: "West End Holdings",
    ...locked,
  },
  {
    id: "property.west-end-tenanted-arcade",
    name: "West End Arcade Unit",
    parcelId: "parcel.west-end.02",
    districtId: "district.west-end",
    propertyTypeId: "property-type.commercial",
    purchasePriceCents: 1_250_000,
    dailyRentCents: 5_000,
    initialOwnerId: "owner.private",
    initialOwnerName: "Local Landlord",
    initiallyForSale: true,
    initiallyForLease: false,
    initialTenant: {
      leaseId: "lease.initial.arcade-tenant",
      tenantId: "tenant.arcade-vendor",
      tenantName: "Arcade Tailor",
      dailyRentCents: 2_500,
      termDays: 10,
    },
  },
  {
    id: "property.old-town-bakery",
    name: "Old Town Bakery Premises",
    parcelId: "parcel.old-town.01",
    districtId: "district.old-town",
    propertyTypeId: "property-type.retail",
    purchasePriceCents: 1_050_000,
    dailyRentCents: 4_500,
    initialOwnerId: "owner.market",
    initialOwnerName: "Southside Property Exchange",
    ...locked,
  },
  {
    id: "property.old-town-courtyard",
    name: "Courtyard Residence",
    parcelId: "parcel.old-town.02",
    districtId: "district.old-town",
    propertyTypeId: "property-type.residential",
    purchasePriceCents: 775_000,
    dailyRentCents: 3_500,
    initialOwnerId: "owner.city",
    initialOwnerName: "City Holdings",
    ...locked,
  },
  {
    id: "property.southside-development-lot",
    name: "Southside Foundry Lot",
    parcelId: "parcel.southside.03",
    districtId: "district.southside",
    propertyTypeId: "property-type.development-site",
    purchasePriceCents: 220_000,
    dailyRentCents: 3_000,
    initialOwnerId: "owner.market",
    initialOwnerName: "Southside Property Exchange",
    initiallyForSale: true,
    initiallyForLease: false,
  },
  {
    id: "property.west-end-development-lot",
    name: "West End Infill Lot",
    parcelId: "parcel.west-end.03",
    districtId: "district.west-end",
    propertyTypeId: "property-type.development-site",
    purchasePriceCents: 350_000,
    dailyRentCents: 4_000,
    initialOwnerId: "owner.market",
    initialOwnerName: "West End Property Exchange",
    initiallyForSale: true,
    initiallyForLease: false,
  },
  {
    id: "property.old-town-yard-lot",
    name: "Old Town Yard Lot",
    parcelId: "parcel.old-town.03",
    districtId: "district.old-town",
    propertyTypeId: "property-type.development-site",
    purchasePriceCents: 425_000,
    dailyRentCents: 5_000,
    initialOwnerId: "owner.market",
    initialOwnerName: "Old Town Property Exchange",
    initiallyForSale: true,
    initiallyForLease: false,
  },
  {
    id: "property.north-heights-estate",
    name: "North Heights Estate",
    parcelId: "parcel.north-heights.01",
    districtId: "district.north-heights",
    propertyTypeId: "property-type.residential",
    purchasePriceCents: 4_800_000,
    dailyRentCents: 18_000,
    initialOwnerId: "owner.private",
    initialOwnerName: "North Crest Realty",
    ...locked,
  },
  {
    id: "property.north-heights-club",
    name: "Crestview Clubhouse",
    parcelId: "parcel.north-heights.02",
    districtId: "district.north-heights",
    propertyTypeId: "property-type.commercial",
    purchasePriceCents: 5_500_000,
    dailyRentCents: 21_000,
    initialOwnerId: "owner.city",
    initialOwnerName: "City Holdings",
    ...locked,
  },
  {
    id: "property.airport-motor-lodge",
    name: "Airport Motor Lodge",
    parcelId: "parcel.airport-district.01",
    districtId: "district.airport-district",
    propertyTypeId: "property-type.commercial",
    purchasePriceCents: 3_500_000,
    dailyRentCents: 14_000,
    initialOwnerId: "owner.private",
    initialOwnerName: "Runway Properties",
    ...locked,
  },
  {
    id: "property.airport-storage",
    name: "Runway Storage Depot",
    parcelId: "parcel.airport-district.02",
    districtId: "district.airport-district",
    propertyTypeId: "property-type.warehouse",
    purchasePriceCents: 4_200_000,
    dailyRentCents: 16_500,
    initialOwnerId: "owner.city",
    initialOwnerName: "City Holdings",
    ...locked,
  },
  {
    id: "property.industrial-cold-store",
    name: "Industrial Cold Store",
    parcelId: "parcel.industrial-park.01",
    districtId: "district.industrial-park",
    propertyTypeId: "property-type.warehouse",
    purchasePriceCents: 3_800_000,
    dailyRentCents: 15_000,
    initialOwnerId: "owner.private",
    initialOwnerName: "Industrial Property Group",
    ...locked,
  },
  {
    id: "property.industrial-machine-shop",
    name: "Machine Shop Annex",
    parcelId: "parcel.industrial-park.02",
    districtId: "district.industrial-park",
    propertyTypeId: "property-type.commercial",
    purchasePriceCents: 2_700_000,
    dailyRentCents: 11_000,
    initialOwnerId: "owner.market",
    initialOwnerName: "San Palmera Property Exchange",
    ...locked,
  },
  {
    id: "property.north-beach-bungalows",
    name: "North Beach Bungalows",
    parcelId: "parcel.north-beach.01",
    districtId: "district.north-beach",
    propertyTypeId: "property-type.residential",
    purchasePriceCents: 3_250_000,
    dailyRentCents: 13_000,
    initialOwnerId: "owner.private",
    initialOwnerName: "Seabright Realty",
    ...locked,
  },
  {
    id: "property.north-beach-kiosk",
    name: "Boardwalk Kiosk",
    parcelId: "parcel.north-beach.02",
    districtId: "district.north-beach",
    propertyTypeId: "property-type.retail",
    purchasePriceCents: 1_900_000,
    dailyRentCents: 8_000,
    initialOwnerId: "owner.city",
    initialOwnerName: "City Holdings",
    ...locked,
  },
  {
    id: "property.downtown-office-suite",
    name: "Downtown Office Suite",
    parcelId: "parcel.downtown.01",
    districtId: "district.downtown",
    propertyTypeId: "property-type.commercial",
    purchasePriceCents: 5_900_000,
    dailyRentCents: 24_000,
    initialOwnerId: "owner.private",
    initialOwnerName: "Central Avenue Realty",
    ...locked,
  },
  {
    id: "property.downtown-record-shop",
    name: "Central Avenue Record Shop",
    parcelId: "parcel.downtown.02",
    districtId: "district.downtown",
    propertyTypeId: "property-type.retail",
    purchasePriceCents: 2_100_000,
    dailyRentCents: 9_000,
    initialOwnerId: "owner.market",
    initialOwnerName: "San Palmera Property Exchange",
    ...locked,
  },
  {
    id: "property.little-havana-market",
    name: "Little Havana Market Hall",
    parcelId: "parcel.little-havana.01",
    districtId: "district.little-havana",
    propertyTypeId: "property-type.retail",
    purchasePriceCents: 2_400_000,
    dailyRentCents: 10_000,
    initialOwnerId: "owner.market",
    initialOwnerName: "San Palmera Property Exchange",
    ...locked,
  },
  {
    id: "property.little-havana-flats",
    name: "Calle Sol Flats",
    parcelId: "parcel.little-havana.02",
    districtId: "district.little-havana",
    propertyTypeId: "property-type.residential",
    purchasePriceCents: 2_850_000,
    dailyRentCents: 12_000,
    initialOwnerId: "owner.private",
    initialOwnerName: "Calle Sol Realty",
    ...locked,
  },
  {
    id: "property.ocean-drive-pavilion",
    name: "Ocean Drive Pavilion",
    parcelId: "parcel.ocean-drive.01",
    districtId: "district.ocean-drive",
    propertyTypeId: "property-type.commercial",
    purchasePriceCents: 6_500_000,
    dailyRentCents: 27_000,
    initialOwnerId: "owner.city",
    initialOwnerName: "City Holdings",
    ...locked,
  },
  {
    id: "property.ocean-drive-courts",
    name: "Ocean Drive Courts",
    parcelId: "parcel.ocean-drive.02",
    districtId: "district.ocean-drive",
    propertyTypeId: "property-type.residential",
    purchasePriceCents: 4_100_000,
    dailyRentCents: 17_000,
    initialOwnerId: "owner.private",
    initialOwnerName: "Coastline Realty",
    ...locked,
  },
  {
    id: "property.port-freight-warehouse",
    name: "Port Freight Warehouse",
    parcelId: "parcel.port-district.01",
    districtId: "district.port-district",
    propertyTypeId: "property-type.warehouse",
    purchasePriceCents: 4_500_000,
    dailyRentCents: 18_000,
    initialOwnerId: "owner.private",
    initialOwnerName: "Harbor Industrial Realty",
    ...locked,
  },
  {
    id: "property.port-cold-dock",
    name: "Cold Dock Storage",
    parcelId: "parcel.port-district.02",
    districtId: "district.port-district",
    propertyTypeId: "property-type.warehouse",
    purchasePriceCents: 5_200_000,
    dailyRentCents: 21_000,
    initialOwnerId: "owner.city",
    initialOwnerName: "City Holdings",
    ...locked,
  },
  {
    id: "property.marina-slip-office",
    name: "Marina Slip Office",
    parcelId: "parcel.marina.01",
    districtId: "district.marina",
    propertyTypeId: "property-type.commercial",
    purchasePriceCents: 7_200_000,
    dailyRentCents: 30_000,
    initialOwnerId: "owner.private",
    initialOwnerName: "Marina Crown Estates",
    ...locked,
  },
  {
    id: "property.marina-terrace",
    name: "Marina Terrace Residence",
    parcelId: "parcel.marina.02",
    districtId: "district.marina",
    propertyTypeId: "property-type.residential",
    purchasePriceCents: 8_500_000,
    dailyRentCents: 36_000,
    initialOwnerId: "owner.private",
    initialOwnerName: "Marina Crown Estates",
    ...locked,
  },
];

export const LEASE_TERM_DAYS = 14;
export const LEASE_DEPOSIT_DAYS = 2;
export const PROPERTY_RESALE_BPS = 8_500;
export const PROPERTY_MARKET_OWNER_ID = "owner.market";

export function validateCityContent(): string[] {
  const errors: string[] = [];
  const districts = new Map<string, DistrictDefinition>();
  const mapCoordinates = new Set<string>();
  for (const district of DISTRICT_DEFINITIONS) {
    if (districts.has(district.id))
      errors.push(`Duplicate district ${district.id}.`);
    districts.set(district.id, district);
    const coordinate = `${district.row}:${district.column}`;
    if (mapCoordinates.has(coordinate))
      errors.push(`District map coordinate ${coordinate} is duplicated.`);
    mapCoordinates.add(coordinate);
    if (
      !Number.isSafeInteger(district.row) ||
      district.row < 0 ||
      district.row > 2 ||
      !Number.isSafeInteger(district.column) ||
      district.column < 0 ||
      district.column > 3
    )
      errors.push(`District ${district.id} has invalid map coordinates.`);
    if (!district.initiallyAccessible && !district.lockedReason?.trim())
      errors.push(
        `Locked district ${district.id} needs an access explanation.`,
      );
  }
  if (districts.size !== 12)
    errors.push("City content must define 12 districts.");
  if (
    DISTRICT_DEFINITIONS.filter((district) => district.initiallyAccessible)
      .length !== 3
  )
    errors.push("Exactly three city districts must be initially accessible.");
  for (const district of DISTRICT_DEFINITIONS) {
    for (const adjacentId of district.adjacentDistrictIds) {
      const adjacent = districts.get(adjacentId);
      if (!adjacent) {
        errors.push(
          `District ${district.id} references unknown ${adjacentId}.`,
        );
      } else if (!adjacent.adjacentDistrictIds.includes(district.id)) {
        errors.push(
          `District adjacency ${district.id}/${adjacentId} is not reciprocal.`,
        );
      } else if (
        Math.abs(district.row - adjacent.row) +
          Math.abs(district.column - adjacent.column) !==
        1
      ) {
        errors.push(
          `District adjacency ${district.id}/${adjacentId} is not orthogonal.`,
        );
      }
    }
  }

  const types = new Set<string>();
  for (const definition of PROPERTY_TYPE_DEFINITIONS) {
    if (types.has(definition.id))
      errors.push(`Duplicate property type ${definition.id}.`);
    types.add(definition.id);
  }
  if (types.size !== 5)
    errors.push("City content must define five property types.");

  const propertyIds = new Set<string>();
  const parcelIds = new Set<string>();
  const propertiesPerDistrict = new Map<string, number>();
  for (const property of PROPERTY_DEFINITIONS) {
    if (propertyIds.has(property.id))
      errors.push(`Duplicate property ${property.id}.`);
    propertyIds.add(property.id);
    if (parcelIds.has(property.parcelId))
      errors.push(`Duplicate parcel ${property.parcelId}.`);
    parcelIds.add(property.parcelId);
    if (!districts.has(property.districtId))
      errors.push(`Property ${property.id} references unknown district.`);
    if (!types.has(property.propertyTypeId))
      errors.push(`Property ${property.id} references unknown property type.`);
    if (!property.initialOwnerId.trim() || !property.initialOwnerName.trim())
      errors.push(`Property ${property.id} needs a defined initial owner.`);
    if (
      !Number.isSafeInteger(property.purchasePriceCents) ||
      property.purchasePriceCents <= 0 ||
      !Number.isSafeInteger(property.dailyRentCents) ||
      property.dailyRentCents <= 0
    )
      errors.push(`Property ${property.id} has invalid price or daily rent.`);
    propertiesPerDistrict.set(
      property.districtId,
      (propertiesPerDistrict.get(property.districtId) ?? 0) + 1,
    );
    if (property.initialTenant) {
      if (
        !property.initialTenant.leaseId.trim() ||
        !property.initialTenant.tenantId.trim() ||
        !property.initialTenant.tenantName.trim() ||
        !Number.isSafeInteger(property.initialTenant.dailyRentCents) ||
        property.initialTenant.dailyRentCents <= 0 ||
        !Number.isSafeInteger(property.initialTenant.termDays) ||
        property.initialTenant.termDays <= 0 ||
        property.initiallyForLease
      )
        errors.push(`Property ${property.id} has an invalid initial lease.`);
    }
  }
  if (propertyIds.size < 20 || propertyIds.size > 30)
    errors.push(
      "First-playable city must define between 20 and 30 properties.",
    );
  for (const district of DISTRICT_DEFINITIONS) {
    if ((propertiesPerDistrict.get(district.id) ?? 0) < 2)
      errors.push(
        `District ${district.id} must define at least two initial properties.`,
      );
  }
  return errors;
}
