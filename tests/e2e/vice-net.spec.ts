import { expect, test } from "@playwright/test";
import { Buffer } from "node:buffer";
import { createInitialState, execute } from "../../src/engine";
import { executeFactionPropertyPurchase } from "../../src/engine/realEstate";

test("navigation badges stay accessible and usable at 320 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Badge Reader");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Badge Reader" }),
  ).toBeVisible();

  const classifieds = page.getByRole("button", {
    name: /^Classifieds, \d+ offers$/,
  });
  await expect(classifieds).toBeVisible();
  await expect(page.getByRole("button", { name: "Messages" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Garage, 4 vehicles available" }),
  ).toBeVisible();
  await classifieds.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Local work" })).toBeVisible();

  const dimensions = await page.evaluate(() => ({
    pageWidth: document.documentElement.scrollWidth,
    viewportWidth: innerWidth,
  }));
  expect(dimensions.pageWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
});

test("owned residential property supports home and rental choices at 320 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Property Owner");
  await page.getByLabel("Difficulty").selectOption("casual");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Property Owner" }),
  ).toBeVisible();

  const created = createInitialState({
    seed: 21_021,
    startingCashCents: 2_000_000,
    playerName: "Property Owner",
    difficulty: "casual",
  });
  if (!created.ok) throw new Error(created.error.message);
  const purchased = execute(created.value, {
    type: "buyProperty",
    requestId: "e2e:m21:buy-flat",
    propertyId: "property.southside-corner-flat",
  });
  if (!purchased.ok) throw new Error(purchased.error.message);
  const slot = await page.evaluate(() => {
    const entry = Object.entries(localStorage).find(([key]) =>
      key.startsWith("neon-syndicate:slot:"),
    );
    if (!entry) throw new Error("Created profile save was not stored.");
    return { key: entry[0], envelope: JSON.parse(entry[1]) };
  });
  slot.envelope.gameState = purchased.value;
  slot.envelope.revision = purchased.value.revision;
  await page.evaluate(
    ({ key, envelope }) => localStorage.setItem(key, JSON.stringify(envelope)),
    slot,
  );
  await page.reload();
  await page.getByRole("button", { name: "Select" }).click();
  await page.getByRole("button", { name: "Properties" }).click();
  const flat = page
    .locator(".property-card")
    .filter({ hasText: "Palm Court Flat" });
  await expect(flat.getByText("Estimated market value")).toBeVisible();
  await flat.getByRole("button", { name: "Make this my home" }).click();
  await expect(
    flat.getByRole("button", { name: "Your current home" }),
  ).toBeVisible();
  await flat
    .getByRole("button", { name: "Move back to rented housing" })
    .click();
  await flat.getByRole("button", { name: "Offer for rent" }).click();
  await flat.getByLabel("Tenant applicant").selectOption("tenant.riskier");
  await flat
    .getByRole("button", { name: "Accept tenant · 14 day lease" })
    .click();
  await expect(flat.getByText(/^Occupied by /)).toBeVisible();

  const dimensions = await page.evaluate(() => ({
    pageWidth: document.documentElement.scrollWidth,
    viewportWidth: innerWidth,
  }));
  expect(dimensions.pageWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
});

test("profile creation survives reload and selection returns to the dashboard", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Mia Chen");
  await page.getByLabel("Difficulty").selectOption("ruthless");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Mia Chen" }),
  ).toBeVisible();
  await page.reload();
  await page.evaluate(() => {
    const entry = Object.entries(localStorage).find(([key]) =>
      key.startsWith("neon-syndicate:slot:"),
    );
    if (!entry) throw new Error("Created profile was not stored.");
    const envelope = JSON.parse(entry[1]);
    envelope.clock.lastCreditedWallMs -= 120_000;
    localStorage.setItem(entry[0], JSON.stringify(envelope));
  });
  await page.getByRole("button", { name: "Select" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Mia Chen" }),
  ).toBeVisible();
  await expect(
    page.getByText(/Return summary: \d+ game minutes credited/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByText("Ruthless")).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("exports a committed save and imports it into a fresh slot after preview", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Transfer Me");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Transfer Me" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Settings" }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export committed save" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("neon-syndicate-Transfer-Me.json");
  const raw = await page.evaluate(
    () =>
      Object.entries(localStorage).find(([key]) =>
        key.startsWith("neon-syndicate:slot:"),
      )?.[1] ?? "",
  );
  await page.getByRole("button", { name: "Switch profile" }).click();
  await page.getByLabel("Choose a save file").setInputFiles({
    name: "export.json",
    mimeType: "application/json",
    buffer: Buffer.from(raw),
  });
  await expect(page.getByText(/Preview: Transfer Me/)).toBeVisible();
  await page.getByRole("button", { name: "Confirm import" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Transfer Me" }),
  ).toBeVisible();
  const profileCount = await page.evaluate(
    () =>
      Object.keys(localStorage).filter((key) =>
        key.startsWith("neon-syndicate:slot:"),
      ).length,
  );
  expect(profileCount).toBe(2);
});

test("imports an M14 schema 12 profile into the release schema 15 slot", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Profile name").fill("M14 Returning Player");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, M14 Returning Player" }),
  ).toBeVisible();
  const legacySave = await page.evaluate(() => {
    const entry = Object.entries(localStorage).find(([key]) =>
      key.startsWith("neon-syndicate:slot:"),
    );
    if (!entry) throw new Error("Created profile was not stored.");
    const envelope = JSON.parse(entry[1]);
    envelope.schemaVersion = 12;
    envelope.contentVersion = "12";
    envelope.gameVersion = "0.1.0";
    envelope.buildId = "76f4872c3d10";
    envelope.gameState.stateVersion = 12;
    delete envelope.gameState.journalArchive;
    return JSON.stringify(envelope);
  });
  await page.getByRole("button", { name: "Switch profile" }).click();
  await page.getByLabel("Choose a save file").setInputFiles({
    name: "m14-profile.json",
    mimeType: "application/json",
    buffer: Buffer.from(legacySave),
  });
  await expect(page.getByText(/Preview: M14 Returning Player/)).toBeVisible();
  await page.getByRole("button", { name: "Confirm import" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, M14 Returning Player" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(
    page.getByText(/App 1\.0\.0 · Build .* · Save schema 15/),
  ).toBeVisible();
});

test("rejects invalid imports and exposes save failures as a read-only profile", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Choose a save file").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("not json"),
  });
  await expect(page.getByRole("alert")).toContainText("Save is not valid JSON");
  await page.getByLabel("Profile name").fill("Storage Failure");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Storage Failure" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Switch profile" }).click();
  await page.evaluate(() => {
    const entry = Object.entries(localStorage).find(([key]) =>
      key.startsWith("neon-syndicate:slot:"),
    );
    if (!entry) throw new Error("Created profile was not stored.");
    const envelope = JSON.parse(entry[1]);
    envelope.clock.lastCreditedWallMs -= 60_000;
    localStorage.setItem(entry[0], JSON.stringify(envelope));
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key.startsWith("neon-syndicate:slot:"))
        throw new DOMException("quota exceeded", "QuotaExceededError");
      original.call(this, key, value);
    };
  });
  await page.getByRole("button", { name: "Select" }).click();
  await expect(page.getByText("READ-ONLY PROFILE")).toBeVisible();
  await expect(page.getByRole("alert")).toContainText(
    /browser storage is full/i,
  );
});

test("starts a timed job, settles payment once and keeps it settled after reload", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-04T12:00:00Z") });
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Job Runner");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await page.getByRole("button", { name: "Classifieds" }).click();
  await page.getByRole("button", { name: "Start fallback job" }).click();
  const countdown = page.getByText(
    "Wash vehicles: 15 game minutes remaining. Payment is recorded at completion.",
  );
  await expect(countdown).toBeVisible();

  await page.clock.fastForward(75_000);
  await expect(countdown).toHaveCount(0);
  const saved = await page.evaluate(() =>
    JSON.parse(
      Object.entries(localStorage).find(([key]) =>
        key.startsWith("neon-syndicate:slot:"),
      )![1],
    ),
  );
  expect(
    saved.gameState.journal.filter(
      (entry: { cause: string }) => entry.cause === "job_payment",
    ),
  ).toHaveLength(1);
  expect(saved.gameState.accounts["account.player.cash"].balanceCents).toBe(
    27_500,
  );

  await page.reload();
  await page.getByRole("button", { name: "Select" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Job Runner" }),
  ).toBeVisible();
  const afterReload = await page.evaluate(() =>
    JSON.parse(
      Object.entries(localStorage).find(([key]) =>
        key.startsWith("neon-syndicate:slot:"),
      )![1],
    ),
  );
  expect(
    afterReload.gameState.journal.filter(
      (entry: { cause: string }) => entry.cause === "job_payment",
    ),
  ).toHaveLength(1);
  expect(
    afterReload.gameState.accounts["account.player.cash"].balanceCents,
  ).toBe(27_500);
});

test("purchases a bicycle and shows the new transport in the garage", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Courier");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await page.getByRole("button", { name: "Garage" }).click();
  await page.getByRole("button", { name: "Purchase Bicycle" }).click();
  await expect(page.getByText("Owned · purchased Day 1")).toBeVisible();
  await page.getByRole("button", { name: "Banking" }).click();
  await expect(page.getByText("$100.00 USD")).toBeVisible();
});

test("selects a district and leases an available property from the city market", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Property Explorer");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Property Explorer" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "City Map" }).click();
  await expect(
    page.getByRole("heading", { name: "San Palmera district map" }),
  ).toBeVisible();
  const portDistrict = page.getByRole("button", {
    name: /Port District Locked · 2 parcels/,
  });
  await portDistrict.focus();
  await page.keyboard.press("Enter");
  await expect(portDistrict).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByText("Access opens with later city progression."),
  ).toBeVisible();
  await page.setViewportSize({ width: 320, height: 800 });
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    )
    .toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "View district properties" }).click();
  await page.getByLabel("Browse district").selectOption("district.southside");
  await expect(
    page.getByRole("heading", { name: "Southside Market Stall" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    )
    .toBeLessThanOrEqual(0);
  await expect(
    page
      .locator(".property-card")
      .filter({ hasText: "Southside Market Stall" })
      .getByRole("button", { name: /Buy · need/ }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Lease · $64.00 refundable deposit" })
    .click();
  await expect(
    page.getByText("Occupied by Property Explorer", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Not available for lease while occupied by Property Explorer.",
    ),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    )
    .toBeLessThanOrEqual(0);

  const saved = await page.evaluate(() =>
    JSON.parse(
      Object.entries(localStorage).find(([key]) =>
        key.startsWith("neon-syndicate:slot:"),
      )![1],
    ),
  );
  expect(saved.gameState.realEstate.leases).toContainEqual(
    expect.objectContaining({
      propertyId: "property.southside-market-stall",
      tenantName: "Property Explorer",
      status: "active",
      depositHeldCents: 6_400,
    }),
  );
  expect(
    saved.gameState.journal.some(
      (entry: { cause: string }) => entry.cause === "property_lease_deposit",
    ),
  ).toBe(true);
});

test("opens the business exchange on a narrow viewport", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Business Explorer");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Business Explorer" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Businesses" }).click();
  await expect(
    page.getByRole("heading", { name: "Business exchange" }),
  ).toBeVisible();
  await expect(
    page.getByText(/Buy or lease an accessible retail or commercial property/),
  ).toBeVisible();
  await page.setViewportSize({ width: 320, height: 800 });
  const dimensions = await page.evaluate(() => ({
    pageWidth: document.documentElement.scrollWidth,
    viewportWidth: innerWidth,
  }));
  expect(dimensions.pageWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
});

test("names a business, assigns staff, and withdraws funds at 320 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Business Cashout");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Business Cashout" }),
  ).toBeVisible();

  const created = createInitialState({
    seed: 22_022,
    startingCashCents: 1_000_000,
    playerName: "Business Cashout",
  });
  if (!created.ok) throw new Error(created.error.message);
  const leased = execute(created.value, {
    type: "leaseProperty",
    propertyId: "property.southside-market-stall",
    requestId: "e2e:m22:lease",
  });
  if (!leased.ok) throw new Error(leased.error.message);
  const established = execute(leased.value, {
    type: "establishBusiness",
    propertyId: "property.southside-market-stall",
    definitionId: "business.trading-stall",
    requestId: "e2e:m22:establish",
  });
  if (!established.ok) throw new Error(established.error.message);
  const businessId = established.value.businessState.businesses[0]!.businessId;
  const funded = execute(established.value, {
    type: "fundBusiness",
    businessId,
    amountCents: 10_000,
    requestId: "e2e:m22:fund",
  });
  if (!funded.ok) throw new Error(funded.error.message);

  const slot = await page.evaluate(() => {
    const entry = Object.entries(localStorage).find(([key]) =>
      key.startsWith("neon-syndicate:slot:"),
    );
    if (!entry) throw new Error("Created profile save was not stored.");
    return { key: entry[0], envelope: JSON.parse(entry[1]) };
  });
  slot.envelope.gameState = funded.value;
  slot.envelope.revision = funded.value.revision;
  await page.evaluate(
    ({ key, envelope }) => localStorage.setItem(key, JSON.stringify(envelope)),
    slot,
  );
  await page.reload();
  await page.getByRole("button", { name: "Select" }).click();
  await page.getByRole("button", { name: "Businesses" }).click();
  const businessCard = page.locator(".business-card").filter({
    has: page.getByRole("heading", {
      name: "Trading Stall · Southside Market Stall",
    }),
  });
  await businessCard.getByLabel("Trading name").fill("Neon Suds");
  await businessCard.getByRole("button", { name: "Save name" }).click();
  const renamedBusinessCard = page.locator(".business-card").filter({
    has: page.getByRole("heading", { name: "Neon Suds" }),
  });
  await expect(
    renamedBusinessCard.getByRole("heading", { name: "Neon Suds" }),
  ).toBeVisible();
  const amount = renamedBusinessCard.getByLabel(/Withdraw to personal cash/);
  await amount.fill("25.50");
  await amount.press("Tab");
  await page.keyboard.press("Enter");
  await expect(
    renamedBusinessCard.getByText("$74.50 USD", { exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Personnel" }).click();
  await page
    .locator(".panel")
    .filter({
      has: page.getByRole("heading", { name: "Available candidates" }),
    })
    .getByRole("button", { name: "Hire" })
    .first()
    .click();
  await page.getByLabel("Business assignment").selectOption(businessId);
  await expect(
    page.getByLabel("Business assignment").locator("option:checked"),
  ).toHaveText("Neon Suds");
  await page.reload();
  await page.getByRole("button", { name: "Select" }).click();
  await page.getByRole("button", { name: "Personnel" }).click();
  await expect(
    page.getByLabel("Business assignment").locator("option:checked"),
  ).toHaveText("Neon Suds");

  const dimensions = await page.evaluate(() => ({
    pageWidth: document.documentElement.scrollWidth,
    viewportWidth: innerWidth,
  }));
  expect(dimensions.pageWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
});

test("leases rival-owned premises on Casual and keeps its owner at 320 px", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Rival Lease Explorer");
  await page.getByLabel("Difficulty").selectOption("casual");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Rival Lease Explorer" }),
  ).toBeVisible();

  const created = createInitialState({
    seed: 1818,
    startingCashCents: 1_000_000,
    playerName: "Rival Lease Explorer",
    difficulty: "casual",
  });
  if (!created.ok) throw new Error(created.error.message);
  const rivalOwned = executeFactionPropertyPurchase(
    created.value,
    {
      type: "buyProperty",
      requestId: "e2e:m18:rival-purchase-stall",
      propertyId: "property.southside-market-stall",
    },
    "organization.moretti-family",
  );
  if (!rivalOwned.ok) throw new Error(rivalOwned.error.message);

  const slot = await page.evaluate(() => {
    const entry = Object.entries(localStorage).find(([key]) =>
      key.startsWith("neon-syndicate:slot:"),
    );
    if (!entry) throw new Error("Created profile save was not stored.");
    return { key: entry[0], envelope: JSON.parse(entry[1]) };
  });
  slot.envelope.gameState = rivalOwned.value;
  slot.envelope.revision = rivalOwned.value.revision;
  await page.evaluate(
    ({ key, envelope }) => localStorage.setItem(key, JSON.stringify(envelope)),
    slot,
  );

  await page.reload();
  await page.getByRole("button", { name: "Select" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Rival Lease Explorer" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 320, height: 800 });
  await page.getByRole("button", { name: "Properties" }).click();
  await page.getByLabel("Browse district").selectOption("district.southside");

  const card = page
    .locator(".property-card")
    .filter({ hasText: "Southside Market Stall" });
  await expect(card.getByText("Moretti Family")).toBeVisible();
  await expect(
    card.getByText(/not offered for player purchase/i),
  ).toBeVisible();
  await expect(card.getByRole("button", { name: /^Buy/ })).toHaveCount(0);
  await expect(
    card.getByRole("button", { name: "Lease · $64.00 refundable deposit" }),
  ).toBeEnabled();
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    )
    .toBeLessThanOrEqual(0);

  await card
    .getByRole("button", { name: "Lease · $64.00 refundable deposit" })
    .click();
  await expect(
    card.getByText("Occupied by Rival Lease Explorer", { exact: true }),
  ).toBeVisible();
  const saved = await page.evaluate(() =>
    JSON.parse(
      Object.entries(localStorage).find(([key]) =>
        key.startsWith("neon-syndicate:slot:"),
      )![1],
    ),
  );
  expect(saved.gameState.realEstate.properties).toContainEqual(
    expect.objectContaining({
      propertyId: "property.southside-market-stall",
      ownerId: "organization.moretti-family",
      forSale: false,
      forLease: false,
    }),
  );
  expect(saved.gameState.realEstate.leases).toContainEqual(
    expect.objectContaining({
      propertyId: "property.southside-market-stall",
      landlordId: "organization.moretti-family",
      tenantName: "Rival Lease Explorer",
      status: "active",
    }),
  );

  await page.reload();
  await page.getByRole("button", { name: "Select" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Rival Lease Explorer" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Properties" }).click();
  const reloadedCard = page
    .locator(".property-card")
    .filter({ hasText: "Southside Market Stall" });
  await expect(
    reloadedCard.getByText("Occupied by Rival Lease Explorer", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    reloadedCard.getByText(
      "Not available for lease while occupied by Rival Lease Explorer.",
    ),
  ).toBeVisible();
  await expect(reloadedCard.getByRole("button", { name: /^Buy/ })).toHaveCount(
    0,
  );
});

test("explains an undeveloped business site at 320 px", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Foundry Owner");
  await page.getByLabel("Difficulty").selectOption("casual");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Foundry Owner" }),
  ).toBeVisible();

  const created = createInitialState({
    seed: 1717,
    startingCashCents: 1_000_000,
    playerName: "Foundry Owner",
    difficulty: "casual",
  });
  if (!created.ok) throw new Error(created.error.message);
  const purchased = execute(created.value, {
    type: "buyProperty",
    requestId: "e2e:purchase-foundry-for-guidance",
    propertyId: "property.southside-development-lot",
  });
  if (!purchased.ok) throw new Error(purchased.error.message);

  const slot = await page.evaluate(() => {
    const entry = Object.entries(localStorage).find(([key]) =>
      key.startsWith("neon-syndicate:slot:"),
    );
    if (!entry) throw new Error("Created profile save was not stored.");
    return { key: entry[0], envelope: JSON.parse(entry[1]) };
  });
  slot.envelope.gameState = purchased.value;
  slot.envelope.revision = purchased.value.revision;
  await page.evaluate(
    ({ key, envelope }) => localStorage.setItem(key, JSON.stringify(envelope)),
    slot,
  );

  await page.reload();
  await page.getByRole("button", { name: "Select" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Foundry Owner" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Businesses" }).click();
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(
    page.getByText(/Develop this lot in Properties first/),
  ).toBeVisible();
  await expect(page.getByLabel("Business type")).toHaveCount(0);
  const dimensions = await page.evaluate(() => ({
    pageWidth: document.documentElement.scrollWidth,
    viewportWidth: innerWidth,
  }));
  expect(dimensions.pageWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
});

test("shows same-origin updates and saves before the reload", async ({
  page,
}) => {
  await page.route("**/version.json**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        appVersion: "1.0.1",
        buildId: "next-build",
        schemaVersion: 15,
      }),
    }),
  );
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Update Save");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Update Save" }),
  ).toBeVisible();
  const revisionBefore = await page.evaluate(
    () =>
      JSON.parse(
        Object.entries(localStorage).find(([key]) =>
          key.startsWith("neon-syndicate:slot:"),
        )![1],
      ).revision as number,
  );
  await expect(page.getByText("Version 1.0.1 is ready.")).toBeVisible();
  await page.getByRole("button", { name: "Save and reload" }).click();
  await expect(
    page.getByRole("heading", { name: "Choose your profile" }),
  ).toBeVisible();
  const revisionAfter = await page.evaluate(
    () =>
      JSON.parse(
        Object.entries(localStorage).find(([key]) =>
          key.startsWith("neon-syndicate:slot:"),
        )![1],
      ).revision as number,
  );
  expect(revisionAfter).toBeGreaterThan(revisionBefore);
});

test("requires confirmation before deleting a profile and its backups", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Delete Me");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Delete Me" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Settings" }).click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page
    .getByRole("button", { name: "Delete this profile and its backups" })
    .click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Delete this profile and its backups" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Choose your profile" }),
  ).toBeVisible();
  await expect(page.getByText("No local profiles yet.")).toBeVisible();
});

test("keeps the dashboard readable at required viewport widths and supports keyboard navigation", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Viewport Check");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Viewport Check" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "City desk" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Needs attention" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Cash outlook" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "First steps" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contacts" })).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Property development" }),
  ).toHaveCount(0);
  await expect(page.getByText("Home rent", { exact: true })).toBeVisible();
  await expect(page.getByText("Living costs", { exact: true })).toBeVisible();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.evaluate(() => ({
      pageWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
    }));
    expect(
      dimensions.pageWidth,
      `horizontal overflow at ${width}px`,
    ).toBeLessThanOrEqual(dimensions.viewportWidth);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus-visible")).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "VICE-NET applications" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Banking" })).toContainText(
    "Banking",
  );
  await expect(page.getByLabel(/password/i)).toHaveCount(0);
});

test("opens the active Personnel app at desktop and phone widths", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Crew Layout");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await page.getByRole("button", { name: "Personnel" }).click();
  await expect(
    page.getByRole("heading", { name: "Crew and payroll" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Hire" }).first(),
  ).toBeVisible();
  await page.setViewportSize({ width: 320, height: 760 });
  const dimensions = await page.evaluate(() => ({
    pageWidth: document.documentElement.scrollWidth,
    viewportWidth: innerWidth,
  }));
  expect(dimensions.pageWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
});

test("borrows within the approved limit and opens financial reporting on mobile", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Finance Check");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await page.getByRole("button", { name: "Banking" }).click();
  await page.getByLabel("Borrow amount (USD)").fill("1000");
  await page.getByRole("button", { name: "Borrow $1,000.00" }).click();
  await expect(page.getByText("Original principal")).toBeVisible();
  await page.getByRole("button", { name: "Financials" }).click();
  await expect(
    page.getByRole("heading", { name: "Financial reports" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Archives" }).click();
  await expect(
    page.getByRole("heading", { name: "Historical ledger archive" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 320, height: 760 });
  const dimensions = await page.evaluate(() => ({
    pageWidth: document.documentElement.scrollWidth,
    viewportWidth: innerWidth,
  }));
  expect(dimensions.pageWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
});

test("opens campaign guidance and simulated city rankings on a phone viewport", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Campaign Explorer");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await page.getByRole("button", { name: "Campaign", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Campaign and long-term goals" }),
  ).toBeVisible();
  await expect(page.getByText("0 of 9 chapters complete")).toBeVisible();
  await expect(page.getByText("Eddie's Garage")).toBeVisible();
  await page.setViewportSize({ width: 320, height: 800 });
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    )
    .toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Rankings", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "San Palmera rankings" }),
  ).toBeVisible();
  await expect(page.getByText("Moretti Family")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    )
    .toBeLessThanOrEqual(0);
});

test("reconciles offline time and presents the return summary at 320 px", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  await page.getByLabel("Profile name").fill("Mobile Return Check");
  await page.getByRole("button", { name: "Create local profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Mobile Return Check" }),
  ).toBeVisible();
  await page.evaluate(() => {
    const entry = Object.entries(localStorage).find(([key]) =>
      key.startsWith("neon-syndicate:slot:"),
    );
    if (!entry) throw new Error("Created profile was not stored.");
    const envelope = JSON.parse(entry[1]);
    envelope.clock.lastCreditedWallMs -= 120_000;
    localStorage.setItem(entry[0], JSON.stringify(envelope));
  });
  await page.reload();
  await page.getByRole("button", { name: "Select" }).click();
  await expect(
    page.getByText(/Return summary: \d+ game minutes credited/),
  ).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    pageWidth: document.documentElement.scrollWidth,
    viewportWidth: innerWidth,
  }));
  expect(dimensions.pageWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
  expect(consoleErrors).toEqual([]);
});
