import { BUSINESS_DEFINITIONS } from "../content/business";
import { PROPERTY_DEFINITIONS } from "../content/city";

export const MAX_BUSINESS_NAME_LENGTH = 40;

export function defaultBusinessName(
  definitionId: string,
  propertyId: string,
): string {
  const business = BUSINESS_DEFINITIONS.find(
    (entry) => entry.id === definitionId,
  );
  const property = PROPERTY_DEFINITIONS.find(
    (entry) => entry.id === propertyId,
  );
  const typeName = business?.name ?? "Business";
  const name = property ? `${typeName} · ${property.name}` : typeName;
  return name.length <= MAX_BUSINESS_NAME_LENGTH
    ? name
    : name.slice(0, MAX_BUSINESS_NAME_LENGTH).trimEnd();
}

export function normalizeBusinessName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  return name.length > 0 && name.length <= MAX_BUSINESS_NAME_LENGTH
    ? name
    : null;
}
