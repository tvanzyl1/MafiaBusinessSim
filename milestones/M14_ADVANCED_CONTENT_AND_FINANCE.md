# M14 — Expanded catalogue and financing

Status: in progress. M13 accepted by owner on 2026-12-05; owner approved the recommended M14 content tranche and loan terms on 2026-12-05.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [05_ECONOMY_AND_FINANCE](../docs/05_ECONOMY_AND_FINANCE.md), [07_PROPERTY_AND_BUSINESSES](../docs/07_PROPERTY_AND_BUSINESSES.md), [08_INVENTORY_AND_LOGISTICS](../docs/08_INVENTORY_AND_LOGISTICS.md), [09_EMPLOYEES_AND_AUTOMATION](../docs/09_EMPLOYEES_AND_AUTOMATION.md), [14_CAMPAIGN_AND_ACHIEVEMENTS](../docs/14_CAMPAIGN_AND_ACHIEVEMENTS.md), [18_CONTENT_SCHEMAS](../docs/18_CONTENT_SCHEMAS.md), [23_BALANCING_GUIDELINES](../docs/23_BALANCING_GUIDELINES.md), [25_BACKLOG](../docs/25_BACKLOG.md).

## Implement

Get owner agreement on specific content tranche and financing rules before implementation. Add scoped businesses (e.g. bar/nightclub/warehouse/garage), vehicles/upgrades, loans/interest/repayment and deeper reporting as approved. Expand event and contact catalogue with validated definitions.

## Acceptance and required tests

Content schema coverage, no broken refs, loan obligations and repayment reconciliation, insolvency, each new business lifecycle, existing saves migrate or retain contracted values; all new mechanics tested and UI accessible.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

No requirement to hit aspirational catalogue counts; deferred casinos/politics/etc only if explicitly approved.

## Handoff

Update DEVELOPMENT_STATUS.md and CHANGELOG.md, record material decisions and any unverified items. Report files changed, commands/results, acceptance checklist, known defects and next action. Stop and request owner acceptance; do not start the next milestone. Next: M15, only after owner acceptance.
