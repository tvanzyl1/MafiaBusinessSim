# M04 — First jobs, contacts and transport

Status: implementation complete and validated; owner acceptance pending. Prerequisite: M03 accepted by owner.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [03_PLAYER_PROGRESSION](../docs/03_PLAYER_PROGRESSION.md), [04_TIME_AND_OFFLINE_SIMULATION](../docs/04_TIME_AND_OFFLINE_SIMULATION.md), [05_ECONOMY_AND_FINANCE](../docs/05_ECONOMY_AND_FINANCE.md), [08_INVENTORY_AND_LOGISTICS](../docs/08_INVENTORY_AND_LOGISTICS.md), [14_CAMPAIGN_AND_ACHIEVEMENTS](../docs/14_CAMPAIGN_AND_ACHIEVEMENTS.md), [18_CONTENT_SCHEMAS](../docs/18_CONTENT_SCHEMAS.md), [23_BALANCING_GUIDELINES](../docs/23_BALANCING_GUIDELINES.md).

## Implement

Add player starting state, rent/living costs, job offers/expiry, timed personal operations, payment, contact unlocks and three transport types. Add classified, contact, garage and banking views; basic onboarding goals. Seed opportunities and minor contacts. Guaranteed fallback work in non-hardcore.

## Acceptance and required tests

First job starts/completes with countdown and ledger, no duplicate settlement after reload; competing assignment rejected; vehicle purchase and requirements; rent/arrears/recovery; offers rotate reproducibly; mobile first gameplay.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

No full campaign, business ownership or faction membership.

## Handoff

Delivered: difficulty-based starting cash; seeded rotating job offers and minor contact names; timed work and exactly-once ledger settlement; vehicle purchases and transport requirements; housing, expenses and recoverable arrears; onboarding goals; Classifieds, Contacts, Garage and Banking apps; schema 1→2 migration that preserves M03 cash.

Validation recorded in DEVELOPMENT_STATUS.md. The E2E runner hang was resolved by moving Vite preview lifecycle management to `scripts/run-e2e.js`; Playwright no longer manages the Windows preview process. `npm run validate` now exits 0 with all eight E2E cases passing. Physical browser/device smoke was not performed. Stop here for owner acceptance; do not start M05 until acceptance and instruction.
