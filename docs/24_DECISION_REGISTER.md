# 24 — Decision register

Status definitions: CONFIRMED = user expressly selected/required; PROPOSED = design or technical default from discussion or starter author, usable within milestone but revisable; DEFERRED = not authorised in initial scope. Owner approval needed to alter confirmed decisions. Record date, ID, decision, rationale, affected specs, migration impact and approval when changed. Baseline compiled 2026-12-04.

## Confirmed

| ID  | Decision                                                                                                                      |
| --- | ----------------------------------------------------------------------------------------------------------------------------- |
| C01 | Browser-only management simulator, 1980s Hotline Miami-inspired styling; no animated character movement.                      |
| C02 | GitHub Pages static hosting, npm local development, Codex implementation.                                                     |
| C03 | Browser local storage, JSON export/import, JS/CSS versioning for updates.                                                     |
| C04 | Start unaffiliated at bottom, earn and grow; chance events, supply incidents, raids, police, abstract bribes and competitors. |
| C05 | Real-time with offline income/progression (supersedes initial turn-based proposal).                                           |
| C06 | Serious tone, occasional dark humour.                                                                                         |
| C07 | Custom character and organisation name.                                                                                       |
| C08 | Player-selectable difficulty rules.                                                                                           |
| C09 | Persistent evolving rival organisations.                                                                                      |
| C10 | Management dashboard within retro OS, fake login concept.                                                                     |
| C11 | Campaign objectives within open-ended sandbox.                                                                                |
| C12 | Rent and basic living expenses only; no survival bars.                                                                        |
| C13 | Permanently 1980s setting, no advancing historical era.                                                                       |
| C14 | Finite properties with new developments over time.                                                                            |
| C15 | Business automation unlocked through managers/employees.                                                                      |
| C16 | Can join, leave or establish organisations.                                                                                   |
| C17 | Purchase or rent properties and separately operate businesses.                                                                |
| C18 | Fixed hand-designed fictional city geography.                                                                                 |
| C19 | Fixed major factions, randomised minor characters/opportunities.                                                              |
| C20 | Comprehensive automated test suites from foundation.                                                                          |

## Proposed implementation defaults

| ID  | Decision / uncertainty                                                                                                                                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P01 | Working names Neon Syndicate: 1986, San Palmera, VICE-NET; original fictional setting.                                                                                                                                                        |
| P02 | TypeScript/React/Vite/Zustand, Vitest/RTL/fast-check/Playwright, npm CI; verify compatible versions at M00.                                                                                                                                   |
| P03 | 5 min real = 1 game hour; cyclical calendar + cumulative day; cap values and starting cash per 23.                                                                                                                                            |
| P04 | Casual/Standard critical offline deferral, Ruthless deadline, Hardcore auto outcomes/permadeath possible; Hardcore locked.                                                                                                                    |
| P05 | Joining rank ladder to possible leadership; founding criteria; exact succession rules require review before implementation.                                                                                                                   |
| P06 | Three markets, finite demand allocation, double-entry ledger, integer cents, working capital and arrears.                                                                                                                                     |
| P07 | 12 districts, proposed geography and early three accessible, 20–30 initial properties; full targets aspirational.                                                                                                                             |
| P08 | Fixed parcels and occupancy units, preserve leases on sale, one unit per building MVP.                                                                                                                                                        |
| P09 | Branching campaign routes including legitimate/faction careers; no forced crime or irreversible failure in standard.                                                                                                                          |
| P10 | Seeded deterministic engine, command atomicity, scheduler phase order, stable tie-breaks; exact algorithm version documented M01.                                                                                                             |
| P11 | Local multiple slots, backups, migrations, writer coordination; import resets wall anchor (no elapsed since export); save quota recovery.                                                                                                     |
| P12 | Vite content hashes and version manifest; no initial service worker; explicit update/save/reload.                                                                                                                                             |
| P13 | Single player, no real authentication, no monetisation, backend, external AI or telemetry.                                                                                                                                                    |
| P14 | All prices, job rewards, duration/risk formulas, thresholds, difficulty modifiers and names provisional.                                                                                                                                      |
| P15 | M00–M16 sequential scope; first playable M06, full rival AI M10; owner acceptance gates.                                                                                                                                                      |
| P16 | Basic employee roles, budgeted manager policies, abstract police investigations, imperfect intelligence.                                                                                                                                      |
| P17 | Active/offline gap detection, checkpoint cadence, proposed import limits, coverage goals, browser writer fallback: new engineering defaults, validate in M02/M15.                                                                             |
| P18 | No real-time manual fast forward or pause in initial UI; virtual clock dev/test only; no anti-cheat.                                                                                                                                          |
| P19 | M06 first businesses trading stall/laundromat/pawn; property prices separate from fit-out; earlier examples superseded as illustrative only.                                                                                                  |
| P20 | M02 writer coordination uses exclusive Web Locks; browsers without Web Locks are read-only for saves. No localStorage lease fallback is claimed.                                                                                              |
| P21 | M03 pre-playable bootstrap used seed 1986 and zero starting cash; M04 preserves that legacy balance while new starts use P22.                                                                                                                 |
| P22 | Provisional M04 starts: cash follows docs/23 by difficulty; Southside apartment rent $40/day + $10/day living costs; motel $25/day + $10/day. Job and vehicle values follow docs/03 and docs/08. Review in M15; legacy saves retain balances. |
| P23 | Provisional M05 catalog uses 24 named properties, two parcels per district and four property types; 14-game-day leases, a refundable deposit of two daily rents and resale at 85% of recorded cost. Initial access is Southside, West End and Old Town. All prices and lease tuning remain configurable for M15 review. |

## Deferred

Multiplayer, remote saves, real authentication, service workers/PWA, intercity expansion, full political system, mod editor, monetisation, tactical gameplay, elaborate succession, luxury/industrial expansions beyond owner-approved M14. See 25. No code implemented or design tuning validated yet.
