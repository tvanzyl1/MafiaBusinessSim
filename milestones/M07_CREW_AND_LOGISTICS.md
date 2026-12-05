# M07 — Employees, operations and supply chains

Status: accepted by owner on 2026-12-05. Prerequisite: M06 accepted by owner on 2026-12-05.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [03_PLAYER_PROGRESSION](../docs/03_PLAYER_PROGRESSION.md), [08_INVENTORY_AND_LOGISTICS](../docs/08_INVENTORY_AND_LOGISTICS.md), [09_EMPLOYEES_AND_AUTOMATION](../docs/09_EMPLOYEES_AND_AUTOMATION.md), [17_DOMAIN_MODELS](../docs/17_DOMAIN_MODELS.md), [18_CONTENT_SCHEMAS](../docs/18_CONTENT_SCHEMAS.md), [20_TEST_STRATEGY](../docs/20_TEST_STRATEGY.md).

## Implement

Implement persistent employee recruitment (worker/driver/security), payroll, roles, manual assignment, vehicles/maintenance, resource reservations, timed supply runs and external delivery option. Integrate staff into businesses; warehouse/storage capability as needed without expanding catalogue unnecessarily.

## Acceptance and required tests

Double booking and overcapacity rejected; cancel releases reserves and valid refund; partial/delay/failure fixture, exact-once settlement; payroll/employee departure; stock transfer conservation and destination space; concurrent operations and offline completion.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

No manager automation or faction hierarchy.

## Handoff

Update DEVELOPMENT_STATUS.md and CHANGELOG.md, record material decisions and any unverified items. Report files changed, commands/results, acceptance checklist, known defects and next action. Stop and request owner acceptance; do not start the next milestone. Next: M08, only after owner acceptance.

Implementation handoff: `$env:CI='true'; npm run validate` passed on 2026-12-05: 49 unit/UI, 17 integration/persistence, 1 simulation and 11 Playwright E2E tests, plus lint, format, typecheck, build and deployment artifact checks. Headless Personnel viewport coverage includes 320px. Physical desktop/mobile smoke and coverage measurement were not performed. See [DEVELOPMENT_STATUS.md](../DEVELOPMENT_STATUS.md) for scope, limitations and test details. Awaiting owner acceptance; M08 has not started.
