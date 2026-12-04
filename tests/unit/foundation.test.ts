import { describe, expect, it } from "vitest";

describe("foundation metadata contract", () => {
  it("uses a positive integer save schema version", () => {
    expect(Number.isSafeInteger(__SCHEMA_VERSION__)).toBe(true);
    expect(__SCHEMA_VERSION__).toBeGreaterThan(0);
  });
});
