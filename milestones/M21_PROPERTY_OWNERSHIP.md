# M21 — Make owned properties useful

Status: implementation complete; awaiting owner acceptance. Authorized by the owner on 2026-12-06.

## Read first

[AGENTS.md](../AGENTS.md), [README](../README.md), [development status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [design bible](../docs/01_GAME_DESIGN_BIBLE.md), [game rules](../docs/02_GAME_RULES.md), [economy and finance](../docs/05_ECONOMY_AND_FINANCE.md), [property and businesses](../docs/07_PROPERTY_AND_BUSINESSES.md), [rival AI](../docs/11_RIVAL_AI.md), [police and risk](../docs/12_POLICE_AND_RISK.md), [domain models](../docs/17_DOMAIN_MODELS.md), [save system](../docs/19_SAVE_SYSTEM.md), [UI and visual identity](../docs/15_UI_AND_VISUAL_IDENTITY.md), [technical architecture](../docs/16_TECHNICAL_ARCHITECTURE.md), [testing strategy](../docs/20_TEST_STRATEGY.md), and the M20 brief.

## Problem

Buying a property currently records an asset and permits resale. A player cannot move into an owned home or list an owned property for rent. Existing rent-income settlement works only when an active lease already names the player as landlord. Resale uses 85% of book value, while the district asset index is reset from owned-parcel counts and does not represent a rising and falling housing market. Maintenance and landlord decisions are absent.

M21 should give ownership practical choices and risks while retaining deterministic, ledgered simulation and existing save progress.

## Proposed vertical slice

### Use an owned home or operate a rental

- Allow the player to select one eligible owned residential property as their residence. Moving in replaces the existing personal housing selection and its rent calculation; it must not create a second personal rent charge. Ownership alone does not make a property a residence.
- Allow an eligible, player-owned, vacant property to be listed and leased to an NPC tenant. A listed rental cannot simultaneously be the player's residence, host a business, be sold, or be developed.
- Preserve existing lease term, occupancy, deposit and district-access rules unless a tested implementation need is documented in a revised plan. Owner rent receipts use scheduled virtual-time settlement, exactly-once IDs and balanced ledger postings.
- Give rental choices a bounded, content-driven profile: a predictable tenant with ordinary rent and a higher-return tenant with a seeded chance of late or missed payments. Show the known rent, deposit, and risk description before accepting. Values and probabilities remain proposed tuning, not confirmed balance decisions.
- Missed rent creates an accounted receivable and arrears, not cash income. The owner can file a civil rent claim in Legal; the case has a visible cost, resolution time and possible outcomes. Resolved claims collect or write off the receivable exactly once. Keep civil claims distinct from criminal investigations.

### Maintain the asset

- Add bounded property condition and scheduled wear for player-owned properties. Surface a maintenance-needed state and a validated repair action with a clear cost before confirmation.
- Repairs and deterioration affect condition and property valuation according to declarative tuning. Maintain separate cash, expense, asset and receivable accounting; no negative cash or unbalanced transactions.
- Keep first-time ownership immediately usable. Default migrated properties to sound condition and no maintenance arrears.

### Let the market move

- Replace the ownership-count-only district asset index with a bounded, seeded market index that can rise and fall over virtual time. Keep stable ordering, stored RNG/version semantics, and the same outcome for identical starting state and time inputs.
- Show current estimated market value separately from book value. Resale proceeds use current market valuation, acquisition index, condition and the existing resale spread so both gains and losses are possible. Record realized gains/losses as separate ledger causes; do not rewrite original acquisition cost.
- Review effects on rival purchase decisions and estimates. Do not reveal exact rival treasury or private tenant information.

### Add a third use: live in it

Owner occupation is the recommended third property role: the player may choose between living in an owned home and earning rent from that property. This makes a residential purchase useful even when rental income is not the preferred path, and creates a meaningful portfolio decision. The primary-residence limit is one property; do not add multiple homes, household members, or survival meters.

## Proposed boundaries

- Include peaceful civil rent claims and property maintenance. Do not add intimidation/heavies, combat, or heat consequences in M21. If later approved, those belong to a separate risk milestone with explicit difficulty and consequence rules.
- Do not add mortgages, property taxes, insurance, multi-unit buildings, tenant-created businesses, renovations, auctions, or a general-purpose court framework.
- Do not change the Casual/Standard rival-leasing rule from M18 or permit rival ownership transfers through these player landlord actions.
- No guaranteed property appreciation. Index bounds and drift, tenant reliability, maintenance rates/costs, claim resolution, and resale spread are configurable proposed defaults pending balance evidence.

## Persistence and accounting

The feature is expected to add property condition and acquisition-market basis, and may extend lease/case records. If required, introduce the next sequential save schema and a pure schema 13→14 migration that preserves cash, ownership, leases, scheduled tasks, journal history, development and RNG state. Existing owned properties migrate at sound condition and their saved book value/current index basis; existing leases continue without being rerolled or repriced. Validate imported state and retain all historical schema fixtures.

Every cash, liability, receivable, expense, valuation and realized sale change must reconcile to the journal. Use integer cents, safe bounds, balanced postings, stable IDs, and atomic rejection. No browser APIs, wall-clock reads, or unseeded randomness in domain logic.

## Acceptance criteria and required tests

- Owner actions can list, rent, occupy, repair, claim rent arrears, and sell only when property, access, occupancy, development, funds and authority rules allow; each invalid command is atomic.
- A player can choose one owned residential property as home, with the correct daily personal housing charge and no duplicate rent. Switching homes or returning to existing housing options preserves settlement and arrears correctly.
- Player landlord leases settle daily receipts once; tenant deposits, arrears, lease expiry, claim filing, claim outcomes, collection, write-off and property relisting reconcile to lease state and journal balances.
- Tenant outcomes replay exactly from the same seed and clock. Claim decisions do not reroll on reload or repeated task processing. No tenant can pay twice for the same due timestamp.
- Property condition remains within bounds; maintenance wear and repairs settle on exact time/cost boundaries; insufficient funds and occupied/developed properties reject without partial effects.
- Market indexes stay within configured bounds, can move in both directions, replay identically for the same seed, and differ for suitable alternate seeds. Sale value can be above or below acquisition cost; acquisition book value stays unchanged until sale; gain/loss postings balance.
- Rival market decisions remain within budget and finite-property constraints. Existing leases and tenant terms survive schema migration unchanged.
- Add unit tests for calculations, state transitions, commands, failure atomicity, ledger balance and bounds; integration tests for buy→occupy/rent→settlement/maintenance→claim or resale; property-based tests for random market ticks and valid/invalid commands; save migration and roundtrip tests; simulation coverage for reliable/delinquent landlords, repair costs and both market cycles; UI and Playwright flows for available actions, explanations, and 320 px layout.
- Preserve all previous assertions. Update `tests/README.md` with SIM-rule traceability, `CHANGELOG.md`, `README.md`, this status file, decision register, and M21 documentation. Run relevant regression suites and `npm run validate`; record actual results and manual checks. Do not commit, push, or deploy without explicit authorization.

## Open tuning questions for implementation

The proposed feature set is implementable, but values need simulation before they are settled: market refresh interval and drift distribution; floor/ceiling; tenant offer frequency/rent premium/default risk; maintenance wear and repair curve; claim fee, delay and success/recovery outcomes; market value condition multiplier; and resale spread. M21 should use a small number of understandable controls, then report seeded sensitivity results rather than assert that property is always profitable.

## Handoff

The owner authorized implementation on 2026-12-06. M21 is the only active milestone; stop after its exit criteria and report the exact validation results and any unresolved decisions.
