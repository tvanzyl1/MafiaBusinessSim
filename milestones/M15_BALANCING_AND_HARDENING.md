# M15 — Simulation balancing, performance and mobile

Status: implementation and automated verification complete; awaiting owner acceptance. Prerequisite M14 was accepted by owner.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [02_GAME_RULES](../docs/02_GAME_RULES.md), [04_TIME_AND_OFFLINE_SIMULATION](../docs/04_TIME_AND_OFFLINE_SIMULATION.md), [19_SAVE_SYSTEM](../docs/19_SAVE_SYSTEM.md), [20_TEST_STRATEGY](../docs/20_TEST_STRATEGY.md), [22_DEPLOYMENT_AND_VERSIONING](../docs/22_DEPLOYMENT_AND_VERSIONING.md), [23_BALANCING_GUIDELINES](../docs/23_BALANCING_GUIDELINES.md).

## Implement

Run full seeded strategy simulations, tune config with before/after reports, measure state size and catch-up performance, test long-run retention/archives, verify responsive UI and actual mobile where possible. Review difficulty, first hour, recovery, market concentration, migration and release scope.

## Acceptance and required tests

365/1000/3650 day scenarios and 100 strategy runs (or recorded approved adjustment), zero invariant failures, reproducible results; coverage measured, no critical regressions, quota stress and mobile tests; document device/hardware and unavailable checks; owner accepts tuning.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

No unapproved new features. Performance claims backed by measured evidence.

## Handoff

Update DEVELOPMENT_STATUS.md and CHANGELOG.md, record material decisions and any unverified items. Report files changed, commands/results, acceptance checklist, known defects and next action. Stop and request owner acceptance; do not start the next milestone. Next: M16, only after owner acceptance.
