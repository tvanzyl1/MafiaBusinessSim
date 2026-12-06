import {
  MAX_SUPPLIER_PRICE_INDEX_BPS,
  MIN_ASSET_PRICE_INDEX_BPS,
} from "../content/rivals";
import { SUPPLIER_STOCK_UNITS } from "../content/workforce";
import type { BusinessDefinition } from "../content/business";
import { PROPERTY_DEFINITIONS, type PropertyDefinition } from "../content/city";
import type { GameState } from "./types";
import type { PropertyState } from "./types";

export function currentPropertyPriceCents(
  state: GameState,
  definition: PropertyDefinition,
): number {
  const index =
    state.rivalEconomyState.districtAssetPriceBps[definition.districtId] ??
    10_000;
  return Math.floor((definition.purchasePriceCents * index) / 10_000);
}

export function currentOwnedPropertyValueCents(
  state: GameState,
  property: PropertyState,
): number {
  const definition = PROPERTY_DEFINITIONS_BY_ID.get(property.propertyId);
  if (!definition || property.bookValueCents <= 0) return 0;
  const currentIndex =
    state.rivalEconomyState.districtAssetPriceBps[definition.districtId] ??
    10_000;
  const acquisitionIndex = property.purchaseMarketIndexBps || 10_000;
  const value =
    (BigInt(property.bookValueCents) *
      BigInt(currentIndex) *
      BigInt(property.condition)) /
    (BigInt(acquisitionIndex) * 100n);
  return value > BigInt(Number.MAX_SAFE_INTEGER)
    ? Number.MAX_SAFE_INTEGER
    : Number(value);
}

const PROPERTY_DEFINITIONS_BY_ID = new Map(
  PROPERTY_DEFINITIONS.map((definition) => [definition.id, definition]),
);

export function currentSupplyUnitPriceCents(
  state: GameState,
  definition: BusinessDefinition,
): number {
  const index =
    state.rivalEconomyState.supplierPriceBps[definition.resourceId] ?? 10_000;
  return Math.floor((definition.supplyUnitCostCents * index) / 10_000);
}

export function supplierPriceIndexBps(availableUnits: number): number {
  const depletion = Math.max(0, SUPPLIER_STOCK_UNITS - availableUnits);
  return Math.min(
    MAX_SUPPLIER_PRICE_INDEX_BPS,
    10_000 + Math.floor((depletion * 10_000) / SUPPLIER_STOCK_UNITS),
  );
}

export function boundedAssetPriceIndexBps(index: number): number {
  return Math.max(MIN_ASSET_PRICE_INDEX_BPS, Math.min(15_000, index));
}
