# M00 — Repository, tooling and build foundation

Status: implemented and verified 2026-12-04; awaiting owner acceptance. Prerequisite: None; initial documentation baseline.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [16_TECHNICAL_ARCHITECTURE](../docs/16_TECHNICAL_ARCHITECTURE.md), [20_TEST_STRATEGY](../docs/20_TEST_STRATEGY.md), [22_DEPLOYMENT_AND_VERSIONING](../docs/22_DEPLOYMENT_AND_VERSIONING.md), [24_DECISION_REGISTER](../docs/24_DECISION_REGISTER.md).

## Implement

Create npm/Vite React TypeScript project with strict settings, pinned supported Node and committed lockfile; set up Zustand, lint/format, Vitest/RTL, fast-check, Playwright and scripts. Create minimal accessible placeholder shell, local production preview, version metadata and hashed build. Prepare CI validation and gated Pages workflow (no publish). Set up test folders and document commands.

## Acceptance and required tests

Clean npm ci works; npm run dev and preview work; all validate scripts genuinely execute applicable checks; smoke unit/UI/browser tests pass; build emits hashed assets and manifest, project subpath works; no secrets or runtime server.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

Do not implement game rules, save storage or full UI.

## Handoff

Update DEVELOPMENT_STATUS.md and CHANGELOG.md, record material decisions and any unverified items. Report files changed, commands/results, acceptance checklist, known defects and next action. Stop and request owner acceptance; do not start the next milestone. Next: M01, only after owner acceptance.
