# M11 — District influence, relationships and finite development

Status: accepted by owner on 2026-12-05. M10 accepted by owner on 2026-12-05.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [06_CITY_AND_TERRITORY](../docs/06_CITY_AND_TERRITORY.md), [07_PROPERTY_AND_BUSINESSES](../docs/07_PROPERTY_AND_BUSINESSES.md), [10_ORGANISATIONS_AND_FACTIONS](../docs/10_ORGANISATIONS_AND_FACTIONS.md), [11_RIVAL_AI](../docs/11_RIVAL_AI.md), [13_EVENT_SYSTEM](../docs/13_EVENT_SYSTEM.md).

## Implement

Add influence scores/normalised shares, dominance/contested flags, faction relationships and alliances/disputes (abstract), map layers and seeded minor faction emergence. Implement development on predefined vacant parcels, ownership/occupancy safeguards, market news, bounded population.

## Acceptance and required tests

Shares sum 100; decay and dominance transitions; fixed geography stable across seeds; development cannot duplicate parcels or orphan tenants; collapse and emergence respect accounts/capacity; relationship between rivals affects events; map legend and accessibility.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

No additional cities or politics expansion.

## Handoff

Implemented influence normalization and transitions, fixed geography, dispute-aware event eligibility, finite seeded emergence/collapse, accessible map layers, safeguarded development and schema 8→9 migration. P29 records new tuning as provisional.

`$env:CI='true'; npm run validate` passed: lint, formatting, typecheck, 82 unit/UI, 21 integration/persistence, 1 simulation, production build, deployment artifact check and 11 Playwright E2E tests. Physical/manual desktop smoke was not performed; Playwright viewport results are headless emulation. See [DEVELOPMENT_STATUS.md](../DEVELOPMENT_STATUS.md) for coverage detail, limitations and acceptance checklist.

Stop for owner acceptance. Do not start M12 before approval.

## Acceptance — 2026-12-05

Owner accepted M11 and authorized progression to M12.
