# Test workspace

Foundation checks: `tests/unit/foundation.test.ts` and `tests/integration/foundation.test.ts`. UI checks: `tests/ui/App.test.tsx` and `tests/e2e/vice-net.spec.ts`. M01 checks: `tests/unit/engine.test.ts` and `tests/simulation/engine-simulation.test.ts`. M02 checks: `tests/unit/clock.test.ts`, `tests/persistence/saves.test.ts`, and `tests/integration/application.test.ts`. `npm run test:deployment` checks built version metadata, hashed assets, and relative project-subpath paths.

| Rule                                                                 | Owning milestone         | Current test                                              |
| -------------------------------------------------------------------- | ------------------------ | --------------------------------------------------------- |
| SIM-002                                                              | M01 ledger               | `engine.test.ts` balanced postings                        |
| SIM-003                                                              | M01 account commands     | `engine.test.ts` insufficient funds                       |
| SIM-012                                                              | M01 deterministic engine | `engine.test.ts` replay and seeded property checks        |
| SIM-013                                                              | M01 command/scheduler    | `engine.test.ts` atomic rejection and overflow            |
| SIM-021                                                              | M01 numeric validation   | `engine.test.ts` safe cents and overflow                  |
| SIM-014                                                              | M02 save migration       | `saves.test.ts` v0 fixture and future-version rejection   |
| SIM-015                                                              | M02 wall clock           | `clock.test.ts` cap, rollback, remainder, repeated resume |
| SIM-024                                                              | M02 save coordination    | `saves.test.ts` exclusive lock, stale revision, backups   |
| SIM-015                                                              | M03 profile resume       | `vice-net.spec.ts` offline return summary                 |
| SIM-014, SIM-024                                                     | M03 save UI              | `vice-net.spec.ts` invalid import and checkpoint failure  |
| SIM-009                                                              | M04 job settlement       | `personal.test.ts` exactly-once settlement across reload  |
| SIM-020                                                              | M04 command UI           | `vice-net.spec.ts` starts work and buys transport         |
| SIM-021                                                              | M04 personal economy     | `personal.test.ts` bounded safe-cent postings             |
| SIM-012–014, SIM-015, SIM-024                                        | M04 regressions          | Engine replay, migration, clock and storage suites        |
| SIM-005, SIM-006, SIM-021, SIM-023, SIM-025                           | M05 property market      | `property.test.ts` owner, occupancy, lifecycle and content |
| SIM-014                                                              | M05 schema migration     | `saves.test.ts` M04 schema 2 → current schema 3           |
| SIM-020                                                              | M05 property UI          | `App.test.tsx`, `vice-net.spec.ts` map, lease and listing  |
| SIM-001, SIM-004, SIM-007–008, SIM-010–011, SIM-016–019, SIM-022–024 | Later owning milestones  | Not implemented; trace when subsystem enters scope        |

Read [test strategy](../docs/20_TEST_STRATEGY.md) and [game rules](../docs/02_GAME_RULES.md). Use injected clocks, seeded RNG, fresh local storage and reproducible property-test seeds as owning systems are introduced. Keep released save fixtures. Record actual validation outputs, not estimated pass counts. Never disable failing tests to pass CI.
