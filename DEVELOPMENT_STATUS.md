# Development status

Status: M03 implemented and validated; awaiting owner acceptance.
Active milestone: M03 handoff. Accepted milestones: M00, M01, M02.

| Item                                   | Status                                                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Game concept and confirmed decisions   | Documented                                                                                                    |
| Provisional tuning and design defaults | Documented; not playtested                                                                                    |
| Repository/tooling                     | Implemented: Node 24 pin, npm lockfile, strict TypeScript, React/Vite/Zustand, lint/format and test scripts   |
| Simulation and UI                      | M01 deterministic engine; M03 responsive VICE-NET profiles, dashboard, settings and locked app navigation     |
| Saves/migrations                       | M02 local versioned slots, migration, backup/recovery and clock reconciliation; M03 save UI and export/import |
| CI and deployment                      | CI validation and manual Pages artifact workflow configured; no deployment                                    |
| Automated tests                        | M00–M03 suites pass; applicable SIM traceability maintained in `tests/README.md`                              |

## M00 handoff — 2026-12-04

Scope delivered: project/tooling foundation, relative-path production build and version metadata, accessible placeholder shell, CI and artifact-only Pages workflow, and documented M00 smoke suites. No game rules, saves or full UI were added. The pre-existing documentation and placeholder files were preserved; the workspace began with all files untracked.

Files added or updated: `.github/workflows/ci.yml`, `.github/workflows/pages.yml`, `.gitignore`, `.nvmrc`, `package.json`, `package-lock.json`, Vite/TypeScript/ESLint/Prettier/Vitest/Playwright configuration, `index.html`, `public/favicon.svg`, `src/`, `scripts/`, M00 smoke tests and traceability notes, `README.md`, `CHANGELOG.md`, this status file, and the M00 brief.

Actual checks:

- `npm ci` — exit 0; 250 packages installed, 0 vulnerabilities.
- `npm run validate` with `CI=true` — exit 0. Lint, formatting, typecheck, 3 unit/UI tests, 1 integration test, build, deployment artifact check and 2 Playwright E2E tests passed. Simulation check reported not applicable before M01.
- `npm run test:coverage` — exit 0; 100% statement, branch, function and line coverage for the one currently covered source file. This is foundation-only coverage, not game-engine coverage.
- `npm run dev -- --host 127.0.0.1` plus `Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5173/` — Vite ready; HTTP 200.
- Build output contains hashed JavaScript/CSS, `.vite/manifest.json`, and `version.json`; the deployment checker confirmed relative asset paths for project subpath hosting.
- Playwright Chromium checked desktop production load and a 390×844 mobile viewport. An interactive production-preview check confirmed the accessible desktop shell, the two-column phone layout, and zero browser console errors. No physical iOS/Android device check was performed.

Limitations: no saves exist yet, so save compatibility and migration checks are deferred to M02. Deterministic engine behavior is deferred to M01. Mobile testing used headless viewport emulation only. Pages workflow builds an artifact and does not publish it. No material design decisions were added.

Acceptance: owner accepted M00 on 2026-12-04; progression to M01 authorized.

## M00 acceptance — 2026-12-04

Owner accepted M00 and authorized progression to M01.

## M01 handoff — 2026-12-04

Scope delivered: pure deterministic engine state factory, safe-cents journal/account model, validated transfer and scheduled-credit commands, atomic virtual-time advancement, stable sequence IDs and due-task ordering, versioned xorshift32 RNG, state validation, replay helper, and SIM traceability. Starting cash is an explicit factory input; no unapproved economic default was selected. No browser APIs, persistence, game businesses, or AI were added.

Files added: `src/engine/` and `tests/unit/engine.test.ts`, `tests/simulation/engine-simulation.test.ts`. Updated: `tests/README.md`, `package.json`, and this status file.

Actual checks:

- `npm run validate` with `CI=true` — exit 0. Lint, format, typecheck; 10 unit/UI tests; 1 integration test; 1 deterministic 30-day simulation smoke; production build and deployment check; 2 Playwright desktop/mobile E2E tests passed.
- Property test: 100 seeded valid transfer amounts preserve safe balances and balanced journal entries.
- Rejection checks covered invalid amount, insufficient funds, duplicate request, and scheduled-credit overflow without mutating the source state.
- `validateState` reconciled all account balances against the journal in the tested scenarios.

Limitations: no UI changed in M01; the earlier M00 preview checks still apply, but no new manual desktop or physical-device checks were performed. No persistence/save compatibility exists until M02. RNG v1 is xorshift32 and its algorithm/version are stored in engine state; future algorithm changes require version-aware handling. Broader SIM rules remain assigned to their owning milestones.

Acceptance: owner accepted M01 on 2026-12-04; progression to M02 authorized.

## M02 handoff — 2026-12-04

Scope delivered: injected wall-time reconciliation with fractional remainder, difficulty caps and rollback handling; serialized envelope/schema validation and a pre-release v0 migration; profile-scoped local storage adapter; revision fencing, exclusive Web Locks coordination, bounded backups and explicit corrupt-save recovery; safe JSON export/import preparation into a fresh slot with wall-anchor reset; application orchestration that commits reconciled time and successful commands before publishing results. M00’s UI remains unchanged. The proposed defaults are configurable: 5,000 ms per game minute, a 60,000 ms wake threshold, provisional caps from docs/04, 15-second checkpoint interval constant, and 5 MiB import bound.

Files added: `src/application/clock.ts`, `src/application/reconcile.ts`, `src/application/profiles.ts`, `src/persistence/save.ts`, `src/persistence/storage.ts`, `src/persistence/profiles.ts`, `tests/unit/clock.test.ts`, `tests/persistence/saves.test.ts`, and `tests/integration/application.test.ts`. Updated: `vitest.config.ts`, `tests/README.md`, `docs/24_DECISION_REGISTER.md` (P20 writer coordination default), `CHANGELOG.md`, this status file, and the M02 brief.

Actual checks:

- `npm run validate` with `CI=true` — exit 0. Lint, format, typecheck; 18 unit/UI tests; 12 integration/persistence tests; 1 deterministic simulation test; build and deployment artifact check; 2 Playwright E2E tests.
- Clock tests cover fractional remainders, backwards wall time, active/offline equivalence, threshold and cap boundaries, excess discard exactly once, and bounded checkpoint interval.
- Persistence tests cover JSON roundtrip, migration/future schema, unsafe keys, size limits, fresh-slot import anchor reset, stale revisions, exclusive writer contention, backup/quota failure, and explicit recovery preserving corrupt source data.
- Integration checks cover save-before-publish behavior, elapsed world time on rejected commands, and due scheduled effects remaining settled after save/reload.

Limitations and unverified items: no UI changed, so no new manual desktop/mobile check was needed; the prior M00 viewport check still applies. No physical mobile devices or real browser multi-tab test was run. Web Locks behavior is tested with an injected lock manager; browsers without Web Locks are blocked from writing. Quota failures use a deterministic storage adapter, not actual browser quota exhaustion. M01 has no operation entity yet, so the exactly-once test uses a scheduled credit, not a completed business operation. Import currently prepares a fresh slot; replacing an existing slot is not exposed. v0 is a test-only pre-release fixture, not a released save format.

Acceptance: owner accepted M02 on 2026-12-04 and authorized progression to M03.

## M02 acceptance — 2026-12-04

Owner accepted M02 and authorized progression to M03.

## M03 handoff — 2026-12-04

Scope delivered: local profile create/select/delete with confirmation, configurable difficulty selection (Hardcore remains locked), responsive VICE-NET navigation and dashboard, settings, committed-save export, preview-and-confirm import into a fresh slot, offline return summary, same-origin update notice with save-before-reload, periodic/visibility clock checkpoints, and readable storage-error/read-only states. Future apps are visibly locked. No login/password or unimplemented game operations are presented. M03 profile bootstrap uses seed 1986 and zero starting cents as provisional defaults; P21 records both for review with M04 onboarding/economy.

Files added: `src/application/profileManager.ts`, `src/store/appStore.ts`. Updated: `src/ui/App.tsx`, `src/ui/styles.css`, `src/persistence/profiles.ts`, `tests/ui/App.test.tsx`, `tests/e2e/vice-net.spec.ts`, `tests/README.md`, `tsconfig.app.json`, `docs/24_DECISION_REGISTER.md`, `README.md`, `CHANGELOG.md`, this file, and M02/M03 briefs.

Actual checks:

- `$env:CI='true'; npm run validate` — exit 0 after final M03 changes. Lint, format, typecheck, 19 unit/UI tests, 12 integration/persistence tests, 1 deterministic simulation test, production build, relative-path deployment metadata check, and 6 Playwright E2E tests passed.
- UI and E2E checks cover create→reload→select, difficulty, locked navigation, offline return summary/dismissal, export/import into a new slot, malformed import, quota failure/read-only handling, same-origin update detection and saved revision before reload, confirmed/cancelled deletion, keyboard focus, no password/login, and 320/390/768/1440 CSS-pixel widths without horizontal overflow.
- Manual interaction was not performed in a physical browser/device. Playwright ran headless against the production preview; viewport checks are emulation only. Physical iOS/Android smoke remains unverified.

Limitations and unverified items: the M03 dashboard is a foundation view; cash starts at provisional $0 and active operations show locked, with no economy or operations implemented. Hardcore remains locked per P04. Browser update checks are optional and same-origin; no update was published. Read-only is used after a valid profile cannot checkpoint. Web Locks cross-tab behavior remains covered by M02 injected-coordinator tests, not a real multi-tab browser test. Browser storage is origin-specific and may be unavailable or cleared. No migration was required; M03 keeps schema version 1.

Acceptance: implemented and validated, pending explicit owner acceptance. Proposed next milestone: M04, only after owner acceptance and instruction.

## Update after each milestone

Record date, milestone, scope delivered, files changed, actual commands and exit codes/test counts, coverage if measured, manual browser/device checks, failures and limitations, decisions, acceptance status and proposed next step. Keep previous entries or link changelog. Owner acceptance must be explicit.
