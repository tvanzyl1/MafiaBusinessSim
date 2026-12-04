# M02 — Real time, offline and saves

Status: accepted by owner 2026-12-04. Prerequisite: M01 accepted by owner.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [02_GAME_RULES](../docs/02_GAME_RULES.md), [04_TIME_AND_OFFLINE_SIMULATION](../docs/04_TIME_AND_OFFLINE_SIMULATION.md), [16_TECHNICAL_ARCHITECTURE](../docs/16_TECHNICAL_ARCHITECTURE.md), [17_DOMAIN_MODELS](../docs/17_DOMAIN_MODELS.md), [19_SAVE_SYSTEM](../docs/19_SAVE_SYSTEM.md), [20_TEST_STRATEGY](../docs/20_TEST_STRATEGY.md), [22_DEPLOYMENT_AND_VERSIONING](../docs/22_DEPLOYMENT_AND_VERSIONING.md).

## Implement

Implement injected wall clock reconciliation, fractional remainder, difficulty caps, scheduler checkpoints, versioned local slots, validation, import/export, migrations, backup/recovery and exclusive writer coordination. Provide minimal test harness or temporary controls if UI not ready. Document unsupported browser fallback and storage failures.

## Acceptance and required tests

Active/offline eligible equivalence; cap discarded once; backwards clock, reload and fractions; operation settlement fixture exact once; import resets anchor; malformed/future imports preserve save; quota/backup failure paths; two-tab writer protection; migration fixtures and storage roundtrip.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

No full VICE-NET UI; no simulated business economy.

## Handoff

Update DEVELOPMENT_STATUS.md and CHANGELOG.md, record material decisions and any unverified items. Report files changed, commands/results, acceptance checklist, known defects and next action. Stop and request owner acceptance; do not start the next milestone. Next: M03, only after owner acceptance.
