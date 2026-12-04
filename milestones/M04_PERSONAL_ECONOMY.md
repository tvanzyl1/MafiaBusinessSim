# M04 — First jobs, contacts and transport

Status: not started. Prerequisite: M03 accepted by owner.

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

Update DEVELOPMENT_STATUS.md and CHANGELOG.md, record material decisions and any unverified items. Report files changed, commands/results, acceptance checklist, known defects and next action. Stop and request owner acceptance; do not start the next milestone. Next: M05, only after owner acceptance.
