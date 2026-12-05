import {
  MAX_SUPPLIER_PRICE_INDEX_BPS,
  MIN_ASSET_PRICE_INDEX_BPS,
} from "../content/rivals";
import { SUPPLIER_STOCK_UNITS } from "../content/workforce";
import type { BusinessDefinition } from "../content/business";
import type { PropertyDefinition } from "../content/city";
import type { GameState } from "./types";

export function currentPropertyPriceCents(
  state: GameState,
  definition: PropertyDefinition,
): number {
  const index =
    state.rivalEconomyState.districtAssetPriceBps[definition.districtId] ??
    10_000;
  return Math.floor((definition.purchasePriceCents * index) / 10_000);
}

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
