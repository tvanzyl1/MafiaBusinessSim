import { PROPERTY_DEFINITIONS } from "../content/city";
import type { GameState } from "./types";

export function propertyDefinitionForState(
  state: GameState,
  propertyId: string,
) {
  const definition = PROPERTY_DEFINITIONS.find(
    (entry) => entry.id === propertyId,
  );
  if (!definition) return undefined;
  const property = state.realEstate.properties.find(
    (entry) => entry.propertyId === propertyId,
  );
  return property?.developedTypeId
    ? { ...definition, propertyTypeId: property.developedTypeId }
    : definition;
}
