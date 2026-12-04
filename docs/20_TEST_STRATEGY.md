# 20 — Testing strategy and quality gates

Vitest unit/integration, React Testing Library for UI, fast-check property tests, Playwright for browser end-to-end, headless deterministic simulation runner. Use injected clocks and fixed seeds; do not sleep real minutes. Failed property tests print seed/path and minimized commands; retain regression fixture. Tests independent; isolate storage, dates, randomness. Never modify real user saves.

| Suite          | Coverage intent                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Unit           | rules, money/rounding, scheduling, RNG, permissions, market, events                                                       |
| Integration    | command→engine→ledger→save→reload, cross-system outcomes                                                                  |
| Property-based | randomized valid/invalid commands, invariant checks after each step                                                       |
| Replay         | exact state equality for identical seed, command sequence, eligible time; compare canonical state excluding wall metadata |
| Persistence    | every released fixture, corrupted/future schema, migration, quota, imports, backups, multi-tab                            |
| Simulation     | player strategies, rival AI, market saturation, recovery, long duration, bounded state                                    |
| UI             | accessible navigation/forms, disabled reasons, status, mobile layout                                                      |
| E2E            | profile→job→save/reload→purchase→operate, offline, updates, import/export                                                 |
| Deployment     | production base path, hashed JS/CSS, manifest, new build and old save                                                     |

Mandatory traceability: each SIM-001..025 test by owning milestone; map test IDs to rule IDs in tests/README or generated report. Include positive, negative, boundary, simultaneous actions, exact once, cancellation, insufficient funds, invalid input. No test weakening/skipping to pass. Coverage proposed ≥85% lines and ≥80% branches for implemented engine at release; critical money/clock/save/reservation paths require explicit branch tests regardless of percentage. Establish achievable incremental baseline M01; do not lower threshold silently. No known P0/P1 issues at release.

## Simulation plans

Seeded scenarios: inactive player 365 days, one business 365, legitimate empire 1000, aggressive abstract expansion 1000, rivals only 3650, 100 random strategy runs. Strategies merchant, nightlife, property, faction loyalist, logistics, aggressive, inactive. Report median and percentiles net worth, time to first business, insolvency/recovery, faction survival, market concentration, event frequency, growth, runtime, state size, invariant failures; no fabricated data. CI smoke bounded (e.g. 5 seeds × 30 days), full suite before beta/release, configurable nightly/manual runs if owner approves. Add long-run state size bounds and benchmark on recorded hardware, not arbitrary universal timings. Test normal active/offline equivalence separately from offline decision rules/caps. Clock backwards, cap exactly and above, fractional remainder, suspended browser, repeated reload, import anchor, multi-tab conflicts. Test Chrome/Chromium, Firefox, WebKit as feasible; Playwright mobile viewport/touch emulation plus manual actual iOS Safari and Android Chrome at release (record if unavailable; do not mark verified).

## npm contract

`dev`, `build`, `preview`, `lint`, `format:check`, `typecheck`, `test` (nonwatch unit/UI), `test:coverage`, `test:integration` (include persistence/regression/property), `test:simulation` (CI smoke; full flag or separate `test:simulation:full`), `test:e2e`, `validate` (lint, format, typecheck, unit, integration, simulation smoke, build, e2e). M00 may use minimal smoke placeholders clearly identified; no fake later-feature tests. CI clean npm ci, browser dependencies, validate; artifacts for failures. Gate milestone on all applicable checks, actual recorded results, owner acceptance; deploy only successful validation of same revision.
