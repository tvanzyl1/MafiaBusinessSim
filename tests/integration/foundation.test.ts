import { describe, expect, it } from "vitest";

describe("foundation integration smoke", () => {
  it("keeps app and schema versions available to the built application", () => {
    expect(__APP_VERSION__).toMatch(/^\d+\.\d+\.\d+/);
    expect(__SCHEMA_VERSION__).toBe(15);
  });
});
