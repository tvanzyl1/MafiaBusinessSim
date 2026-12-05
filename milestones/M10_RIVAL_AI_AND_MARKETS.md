# M10 — Living rival economy and competition

Status: implementation complete; awaiting owner acceptance. Prerequisite: M09 accepted by owner on 2026-12-05.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [05_ECONOMY_AND_FINANCE](../docs/05_ECONOMY_AND_FINANCE.md), [06_CITY_AND_TERRITORY](../docs/06_CITY_AND_TERRITORY.md), [07_PROPERTY_AND_BUSINESSES](../docs/07_PROPERTY_AND_BUSINESSES.md), [10_ORGANISATIONS_AND_FACTIONS](../docs/10_ORGANISATIONS_AND_FACTIONS.md), [11_RIVAL_AI](../docs/11_RIVAL_AI.md), [20_TEST_STRATEGY](../docs/20_TEST_STRATEGY.md).

## Implement

Implement persistent utility AI for four major factions, actual accounts/assets/resources, scheduled choices through shared commands; competitive district demand and deterministic integer allocation, supply/asset prices, NPC budget constraints and insolvency behavior. Imperfect public/estimated projections.

## Acceptance and required tests

No free money or over-allocation; capacity redistribution and stable tie-breaks; rival vs rival purchase; seeded reproducibility; inactive player 365-day simulation, AI-only smoke, insolvency asset accounting; meaningful city changes without player.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

No infinite city development or advanced influence until M11.

## Handoff

Update DEVELOPMENT_STATUS.md and CHANGELOG.md, record material decisions and any unverified items. Report files changed, commands/results, acceptance checklist, known defects and next action. Stop and request owner acceptance; do not start the next milestone. Next: M11, only after owner acceptance.
