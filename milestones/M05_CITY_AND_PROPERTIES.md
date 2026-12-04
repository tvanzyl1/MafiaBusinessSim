# M05 — Fixed city map and property/lease market

Status: implemented and validated; awaiting owner acceptance. Prerequisite: M04 accepted by owner on 2026-12-05.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [05_ECONOMY_AND_FINANCE](../docs/05_ECONOMY_AND_FINANCE.md), [06_CITY_AND_TERRITORY](../docs/06_CITY_AND_TERRITORY.md), [07_PROPERTY_AND_BUSINESSES](../docs/07_PROPERTY_AND_BUSINESSES.md), [15_UI_AND_VISUAL_IDENTITY](../docs/15_UI_AND_VISUAL_IDENTITY.md), [17_DOMAIN_MODELS](../docs/17_DOMAIN_MODELS.md), [18_CONTENT_SCHEMAS](../docs/18_CONTENT_SCHEMAS.md).

## Implement

Author original SVG geography of 12 districts, initially three accessible; fixed parcels and 20–30 named properties, four property types. List/view/buy/sell/lease, ownership and occupancy validation, rent obligations; property dashboard and map/list selection. Existing major factions can appear as static ownership.

## Acceptance and required tests

Map accessible on mobile and keyboard; buy/lease requires funds and valid occupancy; competing acquisition no duplicate owner; tenant preserved on sale, conflicting lease rejected; rent/arrears ledger; locked district explains requirements.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

No autonomous rivals, influence simulation or construction yet.

## Handoff

Implementation and validation are complete; see [DEVELOPMENT_STATUS.md](../DEVELOPMENT_STATUS.md) for actual commands, results, acceptance coverage and unverified physical smoke. P23 contains the provisional configurable property defaults. No known failing checks remain. Owner acceptance is pending; do not start M06 until accepted.
