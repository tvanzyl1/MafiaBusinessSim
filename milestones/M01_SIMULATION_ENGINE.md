# M01 — Core deterministic simulation

Status: implemented and verified 2026-12-04; awaiting owner acceptance. Prerequisite: M00 accepted by owner.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [02_GAME_RULES](../docs/02_GAME_RULES.md), [05_ECONOMY_AND_FINANCE](../docs/05_ECONOMY_AND_FINANCE.md), [16_TECHNICAL_ARCHITECTURE](../docs/16_TECHNICAL_ARCHITECTURE.md), [17_DOMAIN_MODELS](../docs/17_DOMAIN_MODELS.md), [18_CONTENT_SCHEMAS](../docs/18_CONTENT_SCHEMAS.md), [20_TEST_STRATEGY](../docs/20_TEST_STRATEGY.md).

## Implement

Implement minimal state and entity IDs, result/error contract, validated atomic commands, seeded versioned RNG, virtual scheduler and journal/account model. Create initial state factory with opening balances. Add domain validation and deterministic ordering; initial simple commands such as transfer and advance time for testing.

## Acceptance and required tests

Same seed and input reproduce canonical state; rejected commands leave state/RNG/ledger unchanged; balanced journal and safe cents; stable IDs and due order; negative/overflow tests and property tests; engine imports no browser/React APIs.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

No wall-clock, browser saves, businesses or AI yet.

## Handoff

Update DEVELOPMENT_STATUS.md and CHANGELOG.md, record material decisions and any unverified items. Report files changed, commands/results, acceptance checklist, known defects and next action. Stop and request owner acceptance; do not start the next milestone. Next: M02, only after owner acceptance.
