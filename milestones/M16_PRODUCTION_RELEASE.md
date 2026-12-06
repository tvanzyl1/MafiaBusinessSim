# M16 — Release audit and owner-approved Pages deployment

Status: accepted and complete on 2026-12-06. Production deployment and post-deployment verification are recorded in [DEVELOPMENT_STATUS.md](../DEVELOPMENT_STATUS.md). Prerequisite M15 was accepted by owner.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [19_SAVE_SYSTEM](../docs/19_SAVE_SYSTEM.md), [20_TEST_STRATEGY](../docs/20_TEST_STRATEGY.md), [21_IMPLEMENTATION_PLAN](../docs/21_IMPLEMENTATION_PLAN.md), [22_DEPLOYMENT_AND_VERSIONING](../docs/22_DEPLOYMENT_AND_VERSIONING.md), [24_DECISION_REGISTER](../docs/24_DECISION_REGISTER.md).

## Implement

Audit docs and all rules, run full validation, build production artifact with versions, test actual project path and old save upgrade/import/export. Configure gated Pages environment and deploy only with owner approval; verify production URL, cache update flow, mobile offline resumption and rollback/forward-fix guidance.

## Acceptance and required tests

All applicable tests pass, no known P0/P1 defects, previous save fixture passes, actual JS/CSS version change and manifest reload verified, no secrets/console errors, manual mobile checks recorded, owner signs off; distinguish private preview from public release.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

No public deployment without approval; no new mechanics.

## Handoff

Update DEVELOPMENT_STATUS.md and CHANGELOG.md, record material decisions and any unverified items. Report files changed, commands/results, acceptance checklist, known defects and next action. Stop and request owner acceptance; do not start the next milestone. Next: Release maintenance only with owner approval.

## Coverage follow-up — 2026-12-05

Added engine boundary coverage and fixed duplicate applied request IDs in ledger batches. `npm run test:coverage` passed all 150 Vitest tests across 32 files; engine coverage is 86.38% lines and 80.01% branches, meeting the proposed release targets in `docs/20_TEST_STRATEGY.md`. `npm run validate` passed lint, format, typecheck, 118 unit/UI tests, 25 integration tests, 1 simulation test, production build, artifact/project-path smoke and 15 Playwright tests. The 556.01 kB bundle warning remains. No commit, push or deployment was performed; publishing remains gated on explicit owner approval.
