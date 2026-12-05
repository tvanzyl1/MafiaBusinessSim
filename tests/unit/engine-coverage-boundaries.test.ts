import { describe, expect, it } from "vitest";
import { BUSINESS_DEFINITIONS } from "../../src/content/business";
import { PROPERTY_DEFINITIONS } from "../../src/content/city";
import { SUPPLIER_STOCK_UNITS } from "../../src/content/workforce";
import { createInitialState } from "../../src/engine";
import { recordLedgerTransaction } from "../../src/engine/ledger";
import {
  boundedAssetPriceIndexBps,
  currentPropertyPriceCents,
  currentSupplyUnitPriceCents,
  supplierPriceIndexBps,
} from "../../src/engine/marketPricing";
import { propertyDefinitionForState } from "../../src/engine/propertyCatalog";
import { createRng, nextUint32 } from "../../src/engine/rng";
import type { GameState } from "../../src/engine/types";
import {
  MAX_SUPPLIER_PRICE_INDEX_BPS,
  MIN_ASSET_PRICE_INDEX_BPS,
} from "../../src/content/rivals";

function initial(): GameState {
  const result = createInitialState({ seed: 1986, startingCashCents: 100_000 });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function ledgerInput(
  overrides: Partial<Parameters<typeof recordLedgerTransaction>[1]> = {},
): Parameters<typeof recordLedgerTransaction>[1] {
  return {
    requestId: "coverage-ledger-entry",
    minute: 0,
    cause: "job_payment",
    postings: [
      { accountId: "account.player.cash", deltaCents: -100 },
      { accountId: "account.external.world", deltaCents: 100 },
    ],
    ...overrides,
  };
}

describe("M16 deterministic engine boundary coverage", () => {
  it("validates RNG seeds at zero and both unsigned 32-bit boundaries", () => {
    expect(createRng(Number.NaN)).toMatchObject({
      ok: false,
      error: { code: "INVALID_SEED" },
    });
    expect(createRng(-1).ok).toBe(false);
    expect(createRng(0x1_0000_0000).ok).toBe(false);
    expect(createRng(0)).toMatchObject({
      ok: true,
      value: { state: 0x6d2b79f5 },
    });
    const maximum = createRng(0xffff_ffff);
    expect(maximum.ok).toBe(true);
    if (maximum.ok) {
      const next = nextUint32(maximum.value);
      expect(next.value).toBeGreaterThanOrEqual(0);
      expect(next.value).toBeLessThanOrEqual(0xffff_ffff);
      expect(next.rng.state).toBe(next.value);
    }
  });

  it("uses asset and supplier fallback indexes and clamps market extremes", () => {
    const state = initial();
    const property = PROPERTY_DEFINITIONS[0]!;
    const business = BUSINESS_DEFINITIONS[0]!;
    const missingIndexes = structuredClone(state);
    delete missingIndexes.rivalEconomyState.districtAssetPriceBps[
      property.districtId
    ];
    delete missingIndexes.rivalEconomyState.supplierPriceBps[
      business.resourceId
    ];
    expect(currentPropertyPriceCents(missingIndexes, property)).toBe(
      property.purchasePriceCents,
    );
    expect(currentSupplyUnitPriceCents(missingIndexes, business)).toBe(
      business.supplyUnitCostCents,
    );

    missingIndexes.rivalEconomyState.districtAssetPriceBps[
      property.districtId
    ] = 12_345;
    missingIndexes.rivalEconomyState.supplierPriceBps[business.resourceId] =
      9_876;
    expect(currentPropertyPriceCents(missingIndexes, property)).toBe(
      Math.floor((property.purchasePriceCents * 12_345) / 10_000),
    );
    expect(currentSupplyUnitPriceCents(missingIndexes, business)).toBe(
      Math.floor((business.supplyUnitCostCents * 9_876) / 10_000),
    );

    expect(supplierPriceIndexBps(SUPPLIER_STOCK_UNITS)).toBe(10_000);
    expect(supplierPriceIndexBps(SUPPLIER_STOCK_UNITS + 1)).toBe(10_000);
    expect(supplierPriceIndexBps(0)).toBe(MAX_SUPPLIER_PRICE_INDEX_BPS);
    expect(supplierPriceIndexBps(-1)).toBe(MAX_SUPPLIER_PRICE_INDEX_BPS);
    expect(boundedAssetPriceIndexBps(MIN_ASSET_PRICE_INDEX_BPS - 1)).toBe(
      MIN_ASSET_PRICE_INDEX_BPS,
    );
    expect(boundedAssetPriceIndexBps(12_000)).toBe(12_000);
    expect(boundedAssetPriceIndexBps(20_000)).toBe(15_000);
  });

  it("resolves property definitions for missing, undeveloped and developed records", () => {
    const state = initial();
    const property = PROPERTY_DEFINITIONS.find(
      (entry) => entry.propertyTypeId === "property-type.development-site",
    )!;
    const base = propertyDefinitionForState(state, property.id);
    expect(base?.propertyTypeId).toBe(property.propertyTypeId);
    expect(
      propertyDefinitionForState(state, "property.missing"),
    ).toBeUndefined();

    const withoutRecord = structuredClone(state);
    withoutRecord.realEstate.properties =
      withoutRecord.realEstate.properties.filter(
        (entry) => entry.propertyId !== property.id,
      );
    expect(propertyDefinitionForState(withoutRecord, property.id)).toEqual(
      property,
    );

    const developed = structuredClone(state);
    const record = developed.realEstate.properties.find(
      (entry) => entry.propertyId === property.id,
    )!;
    record.developedTypeId = "property-type.commercial";
    expect(propertyDefinitionForState(developed, property.id)).toMatchObject({
      id: property.id,
      propertyTypeId: "property-type.commercial",
    });
  });

  it("rejects malformed ledger request, time, account and amount boundaries atomically", () => {
    const state = initial();
    const journalLength = state.journal.length;
    const invalid = [
      ledgerInput({ requestId: "   " }),
      ledgerInput({ requestId: "x".repeat(121) }),
      ledgerInput({ requestId: state.appliedRequestIds[0]! }),
      ledgerInput({ minute: Number.NaN }),
      ledgerInput({ minute: -1 }),
      ledgerInput({
        postings: [{ accountId: "account.player.cash", deltaCents: 1 }],
      }),
      ledgerInput({
        postings: [
          { accountId: "account.missing", deltaCents: -100 },
          { accountId: "account.external.world", deltaCents: 100 },
        ],
      }),
      ledgerInput({
        postings: [
          { accountId: "account.player.cash", deltaCents: Number.NaN },
          { accountId: "account.external.world", deltaCents: 0 },
        ],
      }),
      ledgerInput({
        postings: [
          { accountId: "account.player.cash", deltaCents: -1 },
          { accountId: "account.external.world", deltaCents: 0 },
        ],
      }),
      ledgerInput({
        postings: [
          {
            accountId: "account.player.cash",
            deltaCents: Number.MAX_SAFE_INTEGER,
          },
          {
            accountId: "account.external.world",
            deltaCents: -Number.MAX_SAFE_INTEGER,
          },
        ],
      }),
      ledgerInput({
        postings: [
          {
            accountId: "account.expense.rent",
            deltaCents: Number.MAX_SAFE_INTEGER,
          },
          { accountId: "account.expense.living", deltaCents: 1 },
          {
            accountId: "account.expense.loan_interest",
            deltaCents: -Number.MAX_SAFE_INTEGER,
          },
          { accountId: "account.expense.business_closure", deltaCents: -1 },
        ],
      }),
      ledgerInput({ appliedRequestIds: ["   "] }),
      ledgerInput({ appliedRequestIds: ["x".repeat(121)] }),
      ledgerInput({ appliedRequestIds: [state.appliedRequestIds[0]!] }),
      ledgerInput({ appliedRequestIds: ["duplicate", "duplicate"] }),
    ];

    for (const input of invalid) {
      const result = recordLedgerTransaction(state, input);
      expect(result.ok).toBe(false);
      expect(state.revision).toBe(0);
      expect(state.journal).toHaveLength(journalLength);
    }
  });

  it("commits a balanced ledger transaction without mutating its source state", () => {
    const state = initial();
    const before = structuredClone(state);
    const result = recordLedgerTransaction(state, ledgerInput());
    expect(result.ok).toBe(true);
    expect(state).toEqual(before);
    if (result.ok) {
      expect(result.value.revision).toBe(state.revision + 1);
      expect(result.value.journal).toHaveLength(state.journal.length + 1);
      expect(result.value.appliedRequestIds).toContain("coverage-ledger-entry");
    }
  });
});
