# Development status

## Management worker-replacement control — 2026-12-10

Added a per-business Management checkbox for automatic worker replacement. Owners can disable replacement attempts while leaving other manager automation active. The existing open exception still needs to be marked reviewed.

Validation: `npm test -- tests/ui/ManagementApp.test.tsx` passed (3 tests); `npm run typecheck`, `npm run lint`, and `npm run format:check` passed. Broader validation was not run.

## M23 implementation — 2026-12-10

Owner authorized M23 implementation on 2026-12-10. The business and personnel scope is confirmed in C29. Added editable trading names, save schema 15 migration, consistent display labels, prevention of dismissed candidates returning to hiring/replacement, and grouped former employment history with individual arrears preserved.

Validation: `npm run validate` passed. Lint, formatting, strict typecheck; 167 unit/UI tests; 28 integration/persistence tests; 2 simulation tests; production build; deployment artifact and project-path checks; and all 20 Playwright E2E tests passed. The build reports the existing >500 kB bundle warning (598.77 kB). Project-path smoke passed at `/MafiaBusinessSim/` with schema 15, no failed assets or console errors, and no 320 px overflow. Manual browser/device verification was not performed.

Status: M23 implementation and automated validation complete; awaiting owner acceptance. No later milestone is authorized.

## Manager reassignment recovery — 2026-12-09

Fixed manager reassignment so an old business policy pauses immediately and records an owner-attention exception. In Management, an unavailable former manager is identified, the stale Resume action is disabled until an eligible supervisor or manager is assigned, and resuming sends the currently selected manager ID. No save schema or confirmed design change.

Validation: `npm run validate` passed: lint, formatting, strict typecheck, 161 unit/UI tests, 27 integration tests, 2 simulation tests, production build, deployment artifact checks, and 20 Playwright E2E tests. The build reports the existing >500 kB bundle warning (595.13 kB). Manual in-browser/mobile verification was not performed.

Status: bug fix complete; M22 accepted by the owner on 2026-12-10. M23 is authorized and in progress; stop for owner acceptance before any later milestone.

## Save storage maintenance — 2026-12-08

Reduced per-profile recovery retention from three full save copies to one. On the next successful save, older backup keys for that profile are removed before the current committed save is copied to its recovery key; the current primary remains intact if backup writing fails. Added actionable storage-quota guidance and clarified the read-only notice for cross-tab writer conflicts. No save schema change.

Validation follow-up: `npm run validate` passed after formatting `src/persistence/profiles.ts` and updating the quota-failure E2E assertion to match the actionable storage-full message. Lint, formatting, typecheck, 159 unit/UI tests, 27 integration/persistence tests, 2 simulation tests, production build, deployment checks, and all 20 E2E tests passed. The build still reports the existing bundle-size warning (>500 kB). Manual iPad/browser verification was not performed.

Status: M22 implementation complete and accepted by the owner on 2026-12-10.
Active milestone: M23. Accepted milestones: M00, M01, M02, M03, M04, M05, M06, M07, M08, M09, M10, M11, M12, M13, M14, M15, M16, M17, M18, M19, M20, M21, M22.

| Item                                   | Status                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Game concept and confirmed decisions   | Documented                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Provisional tuning and design defaults | Documented; M15 simulation review recorded below; balance remains provisional                                                                                                                                                                                                                                                                                                                                                                    |
| Repository/tooling                     | Implemented: Node 24 pin, npm lockfile, strict TypeScript, React/Vite/Zustand, lint/format and test scripts                                                                                                                                                                                                                                                                                                                                      |
| Simulation and UI                      | M01 deterministic engine; M04 personal economy; M05 city/property market; M06 businesses; M07 crew/logistics; M08 events and police pressure; M09 organizations; M10 rival economies and competitive markets; M11 territory and development; M12 managers and automation; M13 campaign and achievements; M14 catalogue, loans and financial reporting; M15 bounded archives and retention; M21 owned homes, rentals, upkeep and market valuation; M22 owner withdrawals; M23 trading names and personnel roster integrity |
| Saves/migrations                       | M02 local versioned slots; migration chain through M23 schema 14→15; detailed ledger retention, monthly archive summaries and compatibility checks                                                                                                                                                                                                                                                                                               |
| CI and deployment                      | CI validation; manual Pages workflow deploys validated `dist` through the `github-pages` environment                                                                                                                                                                                                                                                                                                                                             |
| Automated tests                        | M23 validation: 167 unit/UI, 28 integration/persistence, 2 simulation and 20 E2E tests; lint, format, typecheck, production build, project-path smoke and deployment artifact check                                                                                                                                                                                                                                                              |

## M22 acceptance — 2026-12-10

Owner accepted M22 and authorized M23 implementation.

## M12 acceptance — 2026-12-05

Owner accepted M12 and authorized progression to M13.

## M13 implementation handoff — 2026-12-05

Implemented nine sequential campaign chapters with multiple independent, business and faction paths; daily virtual-time objective reviews; recorded contact arcs and achievements; one-time chapter rewards posted to the balanced ledger; and sustained-influence tracking. Campaign progress is historical after completion, requirements use actual state rather than chapter number to show capabilities, and finishing Chapter IX leaves the sandbox open. The dashboard shows the current goal; Campaign and Rankings apps display route progress, contact arcs, unlocked achievements, current capabilities, and simulated city comparisons. Rankings expose estimated wealth bands, visible holdings and influence, not rival treasury balances. Save schema 10 migrates to schema 11 while preserving prior state. P31 records M13’s values as provisional.

Files added: `src/content/campaign.ts`, `src/engine/campaign.ts`, `src/ui/CampaignApp.tsx`, and `tests/unit/campaign.test.ts`. Updated: engine types, initialization, command/tick evaluation and validation; save migration/version metadata; dashboard/navigation/styles; campaign and ranking UI/E2E tests; `tests/README.md`; P31 in `docs/24_DECISION_REGISTER.md`; `CHANGELOG.md`, `README.md`, and this status file.

Actual checks:

- `npm run validate` — exit 0. Lint, formatting, strict typecheck; 91 unit/UI tests; 23 integration/persistence tests; 1 deterministic simulation; production build and deployment artifact check; 12 Playwright E2E tests.
- CI mismatch investigation: the latest [manual Pages run](https://github.com/tvanzyl1/MafiaBusinessSim/actions/runs/47497764083) failed on the same M12 commit whose push validation passed. Its public check annotation identifies `tests/unit/territory.test.ts:191` timing out at 30 seconds, not the reported Playwright width assertion. That year-long deterministic simulation takes about 24 seconds locally, so its per-test limit is now 60 seconds; assertions are unchanged. The targeted territory suite passed (6 tests), and full `npm run validate` passed after the timeout adjustment.
- The reported `Expected: <= 320, Received: 324` corresponds to a page-width-versus-viewport assertion; it does not match the latest deployment run’s failure annotation. The property-lease test at `tests/e2e/vice-net.spec.ts:183` currently polls the overflow delta against zero. All 12 E2E tests, including that flow and the business exchange narrow-viewport check, passed in the latest local validation.
- Campaign tests cover independent and faction paths, sequential chapter availability, one-time $100 reward posting across save/reload, historical completion after leaving a faction, declarative-content validation, the 30-day/40% influence boundary and reset when influence is lost, contact arcs, and estimated rankings without rival cash exposure.
- Save tests cover schema 10→11 and prior migration chains. E2E checks cover Campaign and Rankings at 320 px with no horizontal overflow. Manual desktop browser and physical mobile checks were not performed; Playwright was headless and mobile verification used viewport emulation. Pages was not dispatched and no deployment occurred.

Limitations and open items: P31 chapter thresholds, $100 rewards, 40%/30-day influence target, and wealth bands are provisional for M15 review. The production bundle is 528.6 kB and triggers Vite’s >500 kB chunk warning; build succeeds. Contact arcs currently cover the four starter contacts. No material confirmed decision was changed.

Acceptance checklist: multiple independent, business and faction paths are viable; chapter completion and rewards persist exactly once; chapters resolve in order and completed goals remain historical; influence requires 30 uninterrupted game days at 40%; no disaster or criminal action is mandatory; Chapter IX keeps the sandbox open; rankings show estimated rival wealth. Automated criteria passed. Manual desktop/mobile checks remain unverified.

Handoff: M13 implementation and automated validation are complete. Await owner acceptance before starting M14.

## M13 acceptance — 2026-12-05

Owner accepted M13 and authorized progression to M14.

## M14 scope approval — 2026-12-05

Owner approved the recommended tranche: garage and bar businesses; box truck and one upgrade path; expanded financial reporting; three additional events and two additional contacts. Owner approved one active player loan up to $25,000 at 12% APR, repaid over twelve monthly game-time installments, with monthly interest on outstanding principal. Missed installments become arrears without late fees or compounding. Existing catalogues had three business types and three vehicles; no loan engine existed. Implementation is in progress; new business and vehicle tuning values remain provisional where not covered by the approved financing terms.

## M14 implementation handoff — 2026-12-05

Implemented the garage and neighborhood bar, including cross-midnight bar hours; added a box truck with one ledgered cargo upgrade, two contact/job unlock paths, and three events. Added a bounded loan engine with a single active loan up to $25,000, 12% APR, twelve installments every 30 game days, interest on outstanding principal, and missed payments recorded as non-compounding arrears. Cash remains nonnegative. Banking exposes the loan and arrears recovery; Financials reports monthly operating results, cash flow, assets, debt and net worth. Save schema 11 migrates to 12 with new accounts/content defaults and vehicle upgrade levels. C21 records the approved terms; P32 records provisional catalogue tuning.

Files added: `src/engine/loans.ts`, `src/ui/FinancialsApp.tsx`, `src/ui/format.ts`, `tests/unit/loans.test.ts`, `tests/unit/vehicles.test.ts`, and `tests/unit/advanced-content.test.ts`. Updated engine commands, state validation, vehicle/business/content catalogues, Banking/navigation/UI/styles, save migration and build metadata, unit/UI/integration/persistence/E2E coverage, SIM traceability, README, changelog and this status file.

Actual checks:

- `$env:CI='true'; npm run validate` — exit 0: lint, formatting, strict typecheck, 98 unit/UI tests, 24 integration/persistence tests, 1 deterministic simulation, production build, deployment artifact check, and 13 Playwright E2E tests.
- Targeted M14 engine/UI suites passed: loans, vehicle upgrade, advanced content, overnight business hours, save schema 11→12 migration, and Banking/Financials interaction.
- The 30-day deterministic simulation now records 137,000 cents of personal arrears, 3,501 journal entries, and 27 event resolutions with the expanded event catalogue; ledger validation remains covered.
- Manual desktop browser and physical mobile checks were not performed. Playwright is headless and uses viewport emulation. Pages was not dispatched and no deployment occurred.

Limitations: business fit-out prices, truck pricing/capacity, and upgrade cost/capacity are provisional. The production JavaScript bundle is 547.33 kB and triggers Vite's 500 kB chunk warning; build succeeds. No service worker, external borrowing service, or real-world financial behavior was introduced.

Acceptance checklist: added content validates with no broken references; loan principal, interest, arrears, repayments and ledger reconcile; negative and boundary loan cases are covered; bar trades overnight; truck upgrade posts an asset cost and is one-time; schema 11 migration preserves existing state. Full automated validation passed, including the M14 E2E loan/report flow at 320 px. Manual desktop/mobile smoke remains unverified.

Handoff: M14 implementation and automated validation are complete and accepted by the owner on 2026-12-05.

## M14 acceptance — 2026-12-05

Owner accepted M14 and authorized progression to M15.

## M15 scope — 2026-12-05

Owner authorized progression to M15. Scope is simulation balancing, performance measurement, save retention/quota hardening, and responsive/mobile verification. No new features or unapproved confirmed design changes.

## M15 implementation handoff — 2026-12-05

Improved deterministic engine performance by cloning journal and request-ID working collections once per command/tick and using copy-on-write helpers for standalone operations. Added schema 13 with detailed ledger retention for 30 game days, monthly summaries by account and cause, archived account opening balances and transaction counts, pinned campaign/loan references, and a bounded recent request-ID cache. Added schema 12→13 migration, validation/reconciliation of archived totals, and an accessible Archives view. P33 records these retention defaults as proposed; they have not been promoted to confirmed decisions.

The 100 seeded 30-day strategy audit completed with zero invariant failures: median cash 600 cents, p10 0, p90 2,141,416 cents, median arrears 54,000 cents, median save 1,235,105 bytes, p90 save 1,242,739 bytes, and ten expected strategy command refusals. Long-horizon scenarios completed with zero invariant failures: 365 days (Standard starter job) in 2.75–4.03 seconds, 1,219,265-byte save; 1,000 days (Ruthless credit and bicycle) in 0.74–1.11 seconds, 1,170,553-byte save; 3,650 days (Hardcore inactive) in 2.46–2.55 seconds, 1,323,032-byte save. Timing varied between repeated local runs; state sizes and canonical state hashes were stable. The 3,650-day scenario retained 2,675 detailed journal entries, archived older entries, and successfully serialized, exported, and decoded the save below the 5 MiB import limit. Identical seeded replay produced the same canonical state hash.

Before journal batching and archiving, measured 365-day simulation took 24.16 seconds and serialized to 12,842,108 bytes; the 1,000-day run took 162.59 seconds and serialized to 32,693,847 bytes. A 3,650-day state reached 115,166,282 bytes and 329,728 journal entries before archival. The final 3,650-day state is 1,323,032 bytes, about 1.15% of that prior size. The 365-day strategy now includes daily fallback work; the 1,000-day comparison uses the same credit-and-bicycle strategy. The balance comparison held Standard difficulty and the $25/15-minute fallback job constant: one shift/day ended with $8,900 arrears; two shifts/day ended with zero arrears against $50 daily housing/living costs. That supports keeping the hourly reward and treating one shift/day as underemployment; no provisional economic price or reward values were changed. Other provisional M13/M14 tuning values remain subject to owner review; these scenarios do not replace human playtesting.

Actual checks on Windows x64 with Node v26.14.0 (processor and memory queries were denied by the environment):

- `npm run validate` — exit 0: lint, format, strict typecheck, 98 unit/UI tests, 25 integration/persistence tests, 1 deterministic simulation, production build, deployment artifact check, and 13 Playwright E2E tests.
- `npm run test:simulation:full` — exit 0: 100 seeded strategy runs; 365-, 1,000- and 3,650-day scenarios; save import/export quota stress; deterministic replay.
- `npm run test:coverage` — exit 0: 72.34% statements, 67.57% branches, 75.78% functions, 74.78% lines.
- Coverage exposed a territory test that assumed all transaction detail remained in the journal; updated it to reconcile archived and retained cause totals without weakening the invariant.
- Playwright exercised Archives at 320 px and found no horizontal overflow. Headless browser checks are viewport emulation; manual desktop browser and physical mobile-device checks were not performed. Production build succeeds with a 555.98 kB JavaScript chunk warning. Pages was not dispatched; no public deployment, commit, or push occurred.

Known tradeoff: a standalone request ID can be reused after it ages out of the recent cache. `system.*` IDs and durable settlement references remain retained. This behavior is disclosed in proposed P33 and needs owner review. M15 implementation and automated checks are complete; stop here for owner acceptance before M16.

## M15 acceptance — 2026-12-05

Owner accepted M15 and authorized progression to M16. P33 remains proposed; milestone acceptance does not promote provisional values to confirmed decisions.

## M16 scope — 2026-12-05

Owner authorized the M16 release audit. Scope: final quality and compatibility audit, project-path production build smoke, prior-save migration/import/export, update manifest and save-before-reload flow, responsive/offline checks, deployment workflow review and release handoff. Public deployment remains gated on explicit owner approval.

## M16 release-candidate handoff — 2026-12-05

Prepared version 1.0.0 with save schema 13. The final `npm run validate` passed: lint, format, typecheck, 118 unit/UI tests, 25 integration/persistence tests, 1 simulation test, production build, deployment artifact check, project-path browser smoke, and all 15 Playwright E2E tests. The E2E suite imports an M14 schema 12 save into schema 13, verifies update save-before-reload, and resumes a saved profile after offline time at 320 px. The project-path smoke serves `dist` at `/MafiaBusinessSim/` and checks app/manifest version parity, hashed JS/CSS loading, no failed requests or console errors, and no 320 px horizontal overflow. Latest validated manifest: app 1.0.0, build `2a5b4075c483`, schema 13. JS `index-BbT-5V-X.js` and CSS `index-D2toaoBT.css` are content-hashed; the candidate JS asset changed with the final source fix.

Live Pages audit at [the project URL](https://tvanzyl1.github.io/MafiaBusinessSim/) returned HTTP 200 for the site, both assets and `version.json`. The deployed build remains M14: app 0.1.0, build `76f4872c3d10`, schema 12. The live page had zero browser console errors; at 320 px its profile selector measured 320 px wide. Current and candidate project paths match. The candidate update flow is exercised locally with a changed same-origin manifest and confirms save-before-reload; the live site has not yet been updated, so post-deployment update behavior remains unverified.

`npm run test:coverage` — exit 0 across all 150 Vitest tests in 32 files: 81.06% lines, 73.58% branches, 78.59% statements and 79.01% functions overall. Engine coverage is 86.38% lines and 80.01% branches, meeting the proposed 85%/80% engine targets in docs/20. Added focused boundaries for engine state, event validation, journal archives and development tasks. Coverage also exposed that `recordLedgerTransaction` did not reject duplicate IDs within one `appliedRequestIds` batch; it now rejects them atomically, with a regression test. The build’s 556.01 kB JavaScript chunk warning remains. A credential-pattern scan found no matches. Action metadata review confirms checkout@v7, setup-node@v7, deploy-pages@v5 and the upload-pages-artifact@v5 composite’s nested upload-artifact@v7 use Node 24. The Pages workflow validates and uploads `dist` in a build job, then deploys only through the `github-pages` environment after that job succeeds; it is manual `workflow_dispatch` with least-privilege job permissions.

Owner confirmed the candidate was pushed and deployed. Production was checked at [the project URL](https://tvanzyl1.github.io/MafiaBusinessSim/) on 2026-12-06: `version.json` returned HTTP 200 with app 1.0.0, build `2e296a94a509`, schema 13, matching `HEAD` and `origin/main`. The page, hashed JS `index-fuiiq7-3.js`, CSS `index-D2toaoBT.css` and manifest all returned HTTP 200. Playwright reported zero console errors and no horizontal overflow at 320 px. The E2E suite on the deployed commit passed schema 12→13 import and update save-before-reload flows. No real production save was modified.

`npm run validate` on `2e296a94a509` — exit 0: lint, formatting, strict typecheck, 118 unit/UI tests, 25 integration/persistence tests, 1 simulation test, production build, deployment artifact/project-path smoke and 15 Playwright E2E tests. `npm run test:coverage` on the earlier M16 audit run passed; engine coverage was 86.38% lines and 80.01% branches. The rebuilt JS chunk is 556.01 kB and still triggers Vite's >500 kB warning. A credential-pattern scan on the audit run found no matches. Workflow action metadata was reviewed; GitHub Pages source and environment reviewer settings were not inspected.

Desktop browser and 320 px viewport smoke are recorded. Physical iOS Safari and Android Chrome checks were unavailable. M16 is accepted and complete; no public-release checks remain beyond those disclosed limitations.

## M16 acceptance — 2026-12-06

Owner accepted M16 after confirming push and production deployment. The live 1.0.0 manifest/build/schema match the deployed repository revision; production assets load, the browser reports no console errors, and the 320 px viewport has no horizontal overflow. `npm run validate` passed on that revision, including save migration and update save-before-reload E2E flows. Physical iOS Safari/Android Chrome checks and repository Pages/environment settings were unavailable or not inspected, as recorded above. M16 is complete; release maintenance requires owner approval.

## M17–M19 planning and M17 acceptance — 2026-12-06

M17 explains why property buy/lease actions are unavailable, identifies rival owners clearly, and explains why a property has no compatible business option (including undeveloped/under-construction sites), without changing market rules. The owner accepted M17 on 2026-12-06. M18 allows player leases of eligible vacant rival-faction-owned premises on Casual and Standard only; Ruthless and Hardcore remain excluded. M19 adds derived navigation badges for current Classifieds offers, pending Messages decisions, unlocked/unowned vehicles, open Management exceptions, and active Legal cases. Their scopes are recorded in [M17](milestones/M17_PROPERTY_AVAILABILITY_EXPLANATIONS.md), [M18](milestones/M18_DIFFICULTY_GATED_RIVAL_LEASING.md), and [M19](milestones/M19_ACTIONABLE_APPLICATION_BADGES.md), with confirmed decisions C22–C25. M18 was authorized after M17 acceptance; M19 waits for M18 acceptance.

Owner accepted M17 and authorized progression to M18. Owner accepted M18 and authorized progression to M19 on 2026-12-06.

## M17 implementation handoff — 2026-12-06

Property cards now explain missing sale and lease actions, distinguish unlisted premises from tenant/business occupancy, and show public names for known rival faction owners. The Business Exchange now explains why an undeveloped development site cannot host a business, shows its construction completion day, uses the property's developed type to offer compatible businesses after completion, and explains other incompatible property types. No market or engine rules changed, and no save schema change was needed.

Files changed: `src/ui/PropertyApps.tsx`, `src/ui/BusinessApps.tsx`, `tests/ui/PropertyAvailability.test.tsx`, `tests/e2e/vice-net.spec.ts`, `tests/README.md`, `milestones/M17_PROPERTY_AVAILABILITY_EXPLANATIONS.md`, `CHANGELOG.md`, `README.md`, and this status file.

Actual checks: `npm run validate` — exit 0. Lint, formatting, strict typecheck; 125 unit/UI tests across 26 files; 25 integration/persistence tests across 5 files; 1 simulation test; production build; deployment artifact/project-path smoke; 16 Playwright E2E tests. The property listing/lease E2E checked the unavailable-lease explanation at 320 px with no horizontal overflow, and the new Foundry-site E2E verified the undeveloped-site explanation, hidden business selector, and no horizontal overflow at 320 px. Component tests cover a rival-owned unlisted property, tenant and business occupancy, undeveloped and under-construction sites, completed commercial development, and an incompatible residential property.

Manual physical-device checks were not performed; responsive verification used headless Playwright at 320 px. The production JavaScript chunk is 557.69 kB and retains Vite's >500 kB warning. No known M17 defects or open decisions remain; C22–C24 are implemented. M17 was accepted and progression to M18 was authorized on 2026-12-06.

## M18 implementation handoff — 2026-12-06

Eligible vacant premises owned by active rival factions are leaseable on Casual and Standard. The same rule is enforced by the engine, so direct commands on Ruthless or Hardcore fail atomically. The property UI shows a lease action for eligible rival property, disables it with the specific reason when blocked, and never offers player purchase of faction property. Player rent stays recorded as property expense; paid rent, arrears payments and deposit offsets credit the landlord faction treasury through balanced postings, while any refundable deposit remainder returns to the tenant. Faction ownership remains unchanged. On lease expiry, lease availability returns only if the faction remains active and the premises are vacant and unreserved; the property is never listed for player sale. Active leases survive a faction changing to dissolved, continue crediting rent/arrears/deposit offsets to its retained treasury account, and do not relist at expiry. The selected lifecycle behavior is recorded for owner review in the M18 brief; no new confirmed decision was added. Rival factions are also prevented from opening a business on premises currently leased by the player.

Files changed for M18: `src/engine/realEstate.ts`, `src/engine/businesses.ts`, `src/ui/PropertyApps.tsx`, `tests/unit/property.test.ts`, `tests/ui/PropertyAvailability.test.tsx`, `tests/e2e/vice-net.spec.ts`, `tests/README.md`, `CHANGELOG.md`, this status file, and M18/M17/implementation-plan milestone documentation. Existing uncommitted planning work from before M18 was preserved.

Actual checks: `npm run validate` — exit 0. Lint, formatting, strict typecheck; 138 unit/UI tests across 26 files; 25 integration/persistence tests across 5 files; 1 simulation test; production build; deployment artifact/project-path smoke; 17 Playwright E2E tests. New tests cover Casual/Standard acceptance, Ruthless/Hardcore command rejection and atomicity, player purchase rejection for faction property, locked/reserved and insufficient-deposit cases, rival business exclusion while a player tenant occupies the property, rent and arrears treasury credits, deposit offset, lease expiry, dissolved-owner handling, and save/reload at 320 px. No schema change or migration was needed. Save schema remains 13.

Manual physical-device checks were not performed. Responsive verification used headless Playwright at 320 px, including a successful rival-lease flow and reload. The production JavaScript chunk is 561.50 kB and retains Vite's >500 kB warning. No known M18 defects remain. M18 was accepted by the owner on 2026-12-06; progression to M19 was authorized. No commit, push, or deployment was performed for M18.

## M18 acceptance — 2026-12-06

Owner accepted M18 and authorized progression to M19.

## M19 implementation handoff — 2026-12-06

At implementation handoff, M19 was complete and awaiting owner acceptance. Navigation badges are derived from the active committed game state: current non-fallback Classifieds offers, pending Messages decisions, unowned catalogue vehicles, open Management exceptions, and active Legal investigations. Zero counts are hidden; visible values cap at `99+`, while accessible names retain the full count. No persisted notification state or schema change is introduced. The owner accepted M19 on 2026-12-06; the acceptance is recorded below.

Files changed for M19: `src/ui/navigationBadges.ts`, `src/ui/App.tsx`, `src/ui/styles.css`, `tests/unit/navigationBadges.test.ts`, `tests/e2e/vice-net.spec.ts`, `tests/README.md`, `CHANGELOG.md`, `README.md`, this status file, M18/M19 milestone briefs, and the implementation plan.

Actual checks:

- `$env:CI='true'; npm run validate` — exit 0: lint, formatting, strict typecheck; 140 unit/UI tests; 25 integration/persistence tests; 1 simulation test; production build; deployment artifact and project-path smoke; 18 Playwright E2E tests.
- Navigation selector tests cover current non-fallback offers (expired/fallback excluded), pending decisions (resolved events and city news excluded), owned vehicles filtered from the catalogue, and open versus resolved management/legal records. Formatting/accessibility helper tests cover hidden zero, singular count, 99/100 display cap, and full count in accessible names.
- Playwright verified populated and hidden-zero accessible button names, keyboard activation, and no horizontal overflow at 320 px. The deployment smoke also reported no console errors or 320 px overflow.
- `git diff --check` — exit 0. No save schema, migration, or persisted notification state changed. No manual physical-device check was performed; Playwright was headless. Pages was not dispatched and no deployment occurred.

The production JavaScript bundle is 562.67 kB and retains Vite's >500 kB warning. No known M19 defects remain. M19 was accepted by the owner on 2026-12-06; progression to M20 planning was authorized. No commit, push, or deployment was performed for M19.

## M19 acceptance — 2026-12-06

Owner accepted M19 and authorized creation of the M20 implementation plan.

## M20 implementation handoff — 2026-12-06

The owner requested the M20 dashboard implementation plan and authorized implementation on 2026-12-06. The implementation is complete and was accepted by the owner on 2026-12-06. The scope is in [M20](milestones/M20_DASHBOARD_REFRESH.md): completed onboarding tasks disappear, the duplicate Contacts card is removed, actionable attention items and active player development are surfaced, and Cash outlook shows arrears, fixed home costs, scheduled obligations, and historical personal cash income.

Files changed for M20: `src/application/dashboard.ts`, `src/engine/personal.ts`, `src/engine/loans.ts`, `src/engine/index.ts`, `src/ui/App.tsx`, `src/ui/styles.css`, `tests/unit/dashboard.test.ts`, `tests/ui/App.test.tsx`, `tests/e2e/vice-net.spec.ts`, `tests/README.md`, `CHANGELOG.md`, `README.md`, `docs/24_DECISION_REGISTER.md`, this file, the implementation plan, and M20 brief.

Actual checks:

- `$env:CI='true'; npm run validate` — exit 0: lint, formatting, strict typecheck; 145 unit/UI tests across 28 files; 25 integration/persistence tests across 5 files; 1 simulation test; production build; deployment artifact/project-path smoke; and 18 Playwright E2E tests.
- Dashboard tests cover urgent-decision ordering and filtering, player-owned building projects, home-cost formulas for all four difficulties, the inclusive 24-hour obligation boundary, scheduled rent/payroll/loan calculations, exclusion beyond the horizon, and seven full days of eligible cash income while excluding loans, transfers, refunds, and asset sales. UI tests cover completed onboarding removal, attention navigation, development navigation, and revised dashboard content.
- Playwright verified the dashboard at 320/390/768/1440 px, keyboard focus and no horizontal overflow. Deployment smoke reported no failed assets, console errors, or 320 px overflow.
- `git diff --check` — exit 0. No save schema, migration, or persisted dashboard state changed. Physical-device checks were not performed. Pages was not dispatched; no deployment occurred.

The production JavaScript bundle is 570.61 kB and retains Vite's >500 kB warning. P34 records the seven completed-day income window and income exclusions as proposed display defaults, not confirmed balance rules. No known M20 defects remain. The owner reports M20 was manually committed, pushed, validated, and deployed to GitHub Pages after acceptance.

## M20 acceptance — 2026-12-06

Owner accepted M20. The owner reports its commit, push, validation, and GitHub Pages deployment are complete. No next milestone is scoped yet.

## M21 implementation handoff — 2026-12-06

M21 implementation is complete and awaits owner acceptance. Owned residential properties can become the player's single home, removing the personal housing rent charge while occupied. Vacant owned properties can be listed to NPC tenants using a predictable base-rent profile or a higher-rent seeded-risk profile. Deposits are held as a liability and escrow asset; missed rent is a receivable, and Legal now tracks paid civil rent claims with a delayed seeded recovery or write-off. Property condition wears weekly and can be repaired for a displayed, ledgered cost. A bounded seeded district price index moves over time; property cards show market estimate beside book value, and resale recognizes gain or loss without rewriting acquisition basis. Listings must be removed before sale. Existing active tenant contracts continue through owner sale as described in the UI.

Save schema 13 migrates to 14. Existing properties enter at 100% condition with acquisition basis at the saved district index; old leases remain unchanged and do not receive tenant risk profiles. M20 dashboard cash outlook uses zero daily rent while the player occupies an owned home. P35 retains all property and tenant values as provisional defaults; M21 scope and deferred violence/heat consequences are recorded in C26.

Files changed include engine property accounting, market updates, validation and commands; schema/save/profile/build metadata; Property Exchange, Legal, Banking and dashboard views; responsive styling; property content; unit, integration, persistence, simulation, UI and Playwright tests; and M21/docs/status/traceability updates.

Actual checks:

- `$env:CI='true'; npm run validate` — exit 0 after final fixes: lint, format, strict typecheck; 154 unit/UI tests across 29 files; 27 integration/persistence tests across 6 files; 2 seeded simulation tests; production build; deployment artifact and project-path smoke; and 19 Playwright E2E tests.
- Unit and integration checks cover home rent replacement, listing/lease eligibility, deposit escrow, rent receipts and receivables, once-only civil claims, maintenance and resale accounting, schema 13→14 defaults and preserved journal, and bounded/replayable generated market ticks. Simulation covers reliable and missed-rent scenarios while the existing 30-day baseline retains its prior event and journal counts. Playwright completed the owner home/rental flow at 320 px and confirmed no horizontal overflow.
- `npm run test:deployment` reported schema 14, hashed relative assets, no failed assets, console errors or 320 px overflow. `git diff --check` was run after edits and passed. Physical-device checks and coverage instrumentation were not run.
- Production build reports a 592.43 kB minified JavaScript chunk (Vite's 500 kB advisory threshold); validation does not fail on the warning. No deployment or commit was performed for M21.

No known failing automated checks remain. Property, market, tenant and claim balance values remain provisional. M21 was accepted by the owner on 2026-12-08; see the acceptance record below.

## M21 acceptance — 2026-12-08

The owner accepted M21. Automated results and unverified manual/device checks remain as recorded in the M21 implementation handoff above. P35's proposed property, market, tenant and claim values remain provisional.

## M22 implementation handoff — 2026-12-08

Implemented one-time withdrawals for active player-owned businesses. Businesses now shows available business cash, an amount input and a withdrawal action. The engine validates positive safe cents, player ownership, active status, account availability, sufficient business cash and a safe resulting personal balance. Each withdrawal posts a balanced `business_owner_withdrawal` ledger transaction from business cash to personal cash. It does not change business profit or expense totals, and the dashboard's personal-income measure continues to exclude transfers. No save schema change was needed; current schema remains 14.

Updated engine command and journal cause types, Businesses controls, economy rules, test traceability, changelog, decision register, M22 brief and this status file. Added unit/UI coverage and a keyboard-operated 320 px Playwright flow.

Actual checks:

- `npm run validate` — exit 0: lint, format, strict typecheck; 159 unit/UI tests; 27 integration/persistence tests; 2 simulation tests; production build; deployment artifact/project-path smoke; and 20 Playwright E2E tests.
- Withdrawal tests cover balanced account movement, unchanged business state, invalid/unsafe/over-balance amounts, missing account and inactive-business rejection, personal-balance overflow, faction authority rejection, duplicate request protection, and disabled unaffordable UI input.
- The E2E withdrawal flow used keyboard navigation at a 320 px viewport and confirmed the updated business balance with no page overflow. Manual desktop and physical-device checks were not performed. Coverage instrumentation was not run.
- Production build succeeds with a 593.93 kB minified JavaScript chunk, above Vite's 500 kB advisory threshold. The deployment artifact check passed; Pages was not dispatched. No commit or push was made.

No known failing automated checks remain. Ad hoc withdrawals are implemented; recurring owner salary remains outside M22. The one-hour offline-cap proposal was discarded; clock behavior was not changed.

Handoff: M22 implementation and automated validation are complete. Stop for owner acceptance before starting another milestone.

## M10 acceptance — 2026-12-05

Owner accepted M10 and authorized progression to M11.

## M11 implementation handoff — 2026-12-05

Implemented daily district influence scores and normalized shares, decay and dominance/contested states, seeded bounded minor-faction emergence, separate ledger-funded faction treasuries and upkeep/collapse, relationship-driven dispute event eligibility, four accessible map layers, and finite development on three predefined parcels. Development reserves cash in escrow, blocks duplicate builds and sale during construction, completes after seven virtual days, updates property value and bounded district population, and adds city news. Save schema 8 migrates to schema 9 while preserving existing progress. P29 records all newly introduced territory and development tuning as provisional.

Files added: `src/content/territory.ts`, `src/engine/territory.ts`, `src/engine/development.ts`, `src/engine/propertyCatalog.ts`, and `tests/unit/territory.test.ts`. Updated: engine state, commands, validation, events, property/business interactions, save/profile/build schema metadata, map and property UI, `tests/`, `tests/README.md`, P29 in `docs/24_DECISION_REGISTER.md`, `CHANGELOG.md`, `README.md`, and this status file.

Actual checks:

- `$env:CI='true'; npm run validate` — exit 0. Lint, format, strict typecheck, 82 unit/UI tests, 21 integration/persistence tests, 1 simulation test, production build and deployment artifact check, and 11 Playwright E2E tests passed.
- M11 tests cover normalized 100-point shares across fixed districts and seeds, daily influence decay and dominance, development reservation/completion and atomic duplicate/insufficient-funds rejection, relationship-gated event targeting, seeded minor-faction emergence bounded by the fixed content pool, and collapse with a balanced treasury refund.
- Migration and regression suites cover schema 8→9, legacy property records and scheduled-task state. E2E checks cover map district selection, map accessibility, property lease flow, and 320-pixel viewport width without horizontal overflow.
- No manual desktop browser or physical mobile device smoke was performed. Playwright ran headless; viewport checks are emulation only. The Pages workflow was not dispatched and no deployment occurred.

Limitations and open items: P29 values are provisional and need M15 balance review. Population is an abstract bounded proxy. Influence is derived from existing fixed properties, businesses, assignments and active minor groups; no new city geography is generated. No additional city or politics expansion was added. Physical-device and manual desktop checks remain unverified.

Acceptance checklist: shares normalize to 100; daily decay recalculates dominance; geography remains fixed between seeds; development is limited to predefined parcels, blocks duplicate builds and occupancy conflicts, and preserves property/account reconciliation; minor emergence and collapse use bounded capacity and balanced accounts; relationship disputes gate district events; the map has a text legend, labeled layer control, accessible district directory and named SVG description. All automated criteria passed.

## M11 acceptance — 2026-12-05

Owner accepted M11 and authorized progression to M12.

## M12 implementation handoff — 2026-12-05

Implemented six-hour virtual-time management reviews, supervisor/business/division manager roles, bounded reorder/repair/replacement/pricing policies, daily automation budgets, deduplicated management exceptions, owner pause/override controls, and an executive dashboard with division views. Automated supply uses the existing supplier and business settlement paths; management cannot sell assets or borrow. Managed open business equipment degrades once per game day. Save schema 9 migrates to schema 10 while preserving existing businesses and adding default equipment condition and management state. P30 records the initial balance and policy defaults as provisional.

Files added: `src/content/management.ts`, `src/engine/management.ts`, `src/ui/ManagementApp.tsx`, `tests/unit/management.test.ts`, and `tests/ui/ManagementApp.test.tsx`. Updated: management roles/workforce, businesses, engine commands/state/types/validation, save migration and version metadata, app navigation/styles, unit/integration/persistence/simulation/E2E coverage, `tests/README.md`, P30 in `docs/24_DECISION_REGISTER.md`, `CHANGELOG.md`, README and this status file.

Actual checks:

- `npm run validate` — exit 0. Lint, format, strict typecheck; 86 unit/UI tests; 22 integration/persistence tests; 1 deterministic simulation; production build and deployment artifact check; 11 Playwright E2E tests.
- Management tests cover offline replenishment and automatic replacement, concurrent daily budget enforcement, insufficient cash exceptions without repeated retry, repair and bounded pricing, manager dismissal/replacement, owner pause/override, and no manager-authorized sale or loan. UI tests cover a 20-business dashboard. Save tests cover schema 9→10 and prior schema migration paths.
- Constrained map/property dropdowns to their container widths and stabilized the property-market viewport E2E check by waiting for the selected view and polling the rendered document width after resize. The strict `scrollWidth <= viewport` condition passed 10 consecutive focused runs and the full E2E suite.
- Manual desktop browser and physical mobile smoke checks were not performed. Playwright ran headless; this milestone has no dedicated E2E flow exercising management interactions. No Pages workflow was dispatched and no deployment occurred.

Limitations and open items: P30 tuning and role salaries are provisional for M15 review. Automated maintenance changes managed open businesses only; un-managed businesses do not degrade. The production bundle reports a chunk slightly above 500 kB; build succeeds, but code splitting may be considered separately. A manager must be assigned in the relevant role for automation; owner controls remain available. No material confirmed design decision was changed.

Acceptance checklist: scheduled offline automation uses virtual-time reviews and shared settlement paths; spending is bounded by the daily budget; insufficient funds create a bounded, deduplicated exception with no runaway retry; managers can be replaced and policies paused/overridden; managers cannot sell assets or borrow; the dashboard renders 20 businesses and division views. All automated criteria passed. Manual desktop/mobile smoke remains unverified.

Handoff: M12 implementation and automated validation are complete. Await owner acceptance before starting M13.

## GitHub Pages deployment maintenance — 2026-12-05

Updated the manual Pages workflow to deploy the validated `dist` artifact through the `github-pages` environment. The repository Pages source must be set to **GitHub Actions**; serving the repository root loads Vite's development HTML and requests `/src/main.tsx`. Upgraded the Pages artifact/deploy actions to Node 24-compatible releases and strengthened the deployment artifact check. `npm run validate` passed after these changes: 76 unit/UI, 21 integration, 1 simulation and 11 E2E tests, plus production build and deployment artifact check. The workflow was not dispatched, so the public URL has not been reverified.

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

Acceptance: owner accepted M03 on 2026-12-04 and authorized progression to M04.

## M03 acceptance — 2026-12-04

Owner accepted M03 and authorized progression to M04.

## M04 implementation handoff — 2026-12-04

Implemented the first personal economy slice: difficulty-based starting funds; seeded rotating job offers and minor contacts; one timed personal operation at a time; exactly-once job payment through the balanced journal; bicycle, sedan and van purchases; housing changes, daily rent/living costs and arrears recovery; onboarding goals; and Classifieds, Contacts, Garage and Banking views. Save schema 1 migrates to schema 2 while preserving the legacy cash balance. Provisional tuning follows P22 and remains subject to review in M15. No business ownership, factions or campaign systems were added.

Files added: `src/content/personal.ts`, `src/engine/ledger.ts`, `src/engine/personal.ts`, `tests/unit/personal.test.ts`. Updated: `src/engine/`, `src/application/profileManager.ts`, `src/persistence/save.ts`, `src/store/appStore.ts`, `src/ui/`, `tests/`, Vite/schema metadata, `scripts/check-build.js`, `README.md`, `CHANGELOG.md`, `docs/24_DECISION_REGISTER.md`, this file and the M03/M04 briefs.

Validation results:

- `$env:CI='true'; npm run validate` — lint, format check, typecheck, unit/UI tests (26), integration tests (13), simulation (1), production build and deployment artifact check all passed. Playwright launched 8 E2E cases and printed 8 completion markers, but its process did not return a summary or exit. The run was interrupted, so the E2E stage and overall validation are **not passed**.
- Repeated `npm run test:e2e -- --reporter=line` and an isolated viewport test reproduced the runner hang. Excluding the viewport test also showed the same non-exiting behavior after the remaining cases. No Playwright result summary was available to attribute a failing assertion.
- `git diff --check` — no whitespace errors; Git printed line-ending conversion warnings for modified files.
- Coverage was not measured. No physical desktop/mobile browser or device smoke was performed. The intended viewport checks exist in Playwright but have not been counted as passing in this handoff.

The runner issue and its resolution are recorded below. Owner decision: pending M04 acceptance; M05 has not started.

## M04 Playwright runner resolution — 2026-12-05

Root cause: all browser tests completed, but Playwright hung in teardown while terminating its managed `webServer` process tree on Windows. It never returned the test summary or exited. Changed `test:e2e` to call `scripts/run-e2e.js`, which starts the Vite preview as a direct Node child, waits for the local server, runs Playwright, then terminates the preview child itself. Removed Playwright-managed `webServer` teardown from `playwright.config.ts`.

Actual verification:

- `$env:CI='true'; npm run test:e2e -- --reporter=list` — exit 0; all 8 E2E cases passed and the process exited cleanly.
- `$env:CI='true'; npm run validate` — exit 0. Lint, formatting, typecheck, 26 unit/UI tests, 13 integration tests, 1 simulation test, production build, deployment artifact check and 8 Playwright E2E tests passed.
- Physical desktop/mobile browser smoke was not performed; viewport coverage ran headlessly in Playwright. Coverage was not measured.

Owner accepted M04 on 2026-12-05 and authorized progression to M05.

## M04 acceptance — 2026-12-05

Owner accepted M04 and authorized progression to M05.

## M05 implementation handoff — 2026-12-05

Implemented an original fixed 12-district city map with three initially accessible districts, 24 named parcels across four property types, and static initial owners. Added accessible map and property-market screens; validated purchase, sale, leasing, occupancy, daily rent, arrears, refundable deposits, lease expiry and tenant preservation on sale. Save schema 2 migrates to schema 3 while preserving M04 profile, clock, cash and personal-economy state. M05 does not add rivals, influence or construction.

Files added: `src/content/city.ts`, `src/engine/realEstate.ts`, `src/ui/PropertyApps.tsx`, `tests/unit/property.test.ts`. Updated: engine state, validation, commands and scheduler; save migration and schema metadata; VICE-NET UI and responsive styles; integration, persistence, UI and Playwright tests; test traceability; `README.md`, `CHANGELOG.md`, `docs/24_DECISION_REGISTER.md`, this file and M04/M05 briefs.

Actual checks:

- `$env:CI='true'; npm run validate` — exit 0. ESLint, Prettier, TypeScript typecheck, 32 unit/UI tests, 14 integration tests, 1 simulation test, production build, deployment artifact check, and all 9 Playwright E2E tests passed. The Playwright process returned cleanly.
- Property tests cover initial map/content invariants, acquisition and sale ledger postings, duplicate ownership rejection, tenant preservation, conflicting occupancy, locked-district explanation, rent arrears and repayment, exactly-once scheduled settlement after reload, lease expiry/deposit settlement, and insufficient funds.
- Migration tests cover an M04 schema 2 save migrating to schema 3 without losing existing cash/profile/clock state. E2E covers keyboard map selection, a 320px map/property viewport, and a complete property lease flow. Existing regressions remained green.
- `git diff --check` — exit 0; Git emitted only line-ending conversion warnings for modified files.

Manual desktop/mobile browser and physical-device smoke were not performed. Responsive widths, keyboard interaction and the property journey were checked headlessly in Playwright only. Coverage was not measured. No known failing checks remain. P23 property counts, starting access, lease length/deposit and resale rate are configurable provisional defaults awaiting later balance review; they have not been promoted to confirmed design.

Acceptance: owner accepted M05 on 2026-12-05 and authorized progression to M06.

## M05 acceptance — 2026-12-05

Owner accepted M05 and authorized progression to M06.

## M06 implementation handoff — 2026-12-05

Implemented trading stalls, laundromats and pawn shops on eligible player-owned or leased premises; separate business cash accounts; manual stock purchases; owner-operated staffing controls; opening hours and prices; capacity upgrades; hourly demand allocation; operating costs and arrears; per-business sales/COGS/profit reports; closure and sale. A leased-unit expiry closes its active business and settles remaining stock/equipment through the ledger. Save schema 3 migrates to schema 4 with empty business state and preserved M05 progress. Full crew, logistics and dynamic AI remain out of scope.

Files added: `src/content/business.ts`, `src/engine/businesses.ts`, `src/ui/BusinessApps.tsx`, `tests/unit/business.test.ts`, `tests/integration/business.test.ts`. Updated: engine types/state/commands/scheduler/validation; M05 lease expiry and property sale safeguards; schema migration and metadata; app navigation and styles; persistence, UI, integration and E2E tests; test traceability; `README.md`, `CHANGELOG.md`, `docs/24_DECISION_REGISTER.md`, this file and M05/M06 briefs.

Actual checks:

- `$env:CI='true'; npm run validate` — exit 0. ESLint, Prettier, TypeScript typecheck, 39 unit/UI tests, 16 integration tests, 1 simulation test, production build, deployment artifact check and all 10 Playwright E2E tests passed; the Playwright process exited cleanly.
- Business tests cover content validation; earn→lease→fit-out→fund→stock→hourly trade→schema 4 save/reload; finite shared demand; stock depletion; midnight operating costs and arrears; insufficient funds; property sale blocking; equipment/inventory sale accounting; and lease expiry closure. M05 schema 3 migration preserves existing state and initializes empty business records.
- Playwright checked business navigation and the 320px layout. No physical desktop/mobile browser or device smoke was performed. Automated viewport and keyboard checks are headless only. Coverage was not measured.
- `git diff --check` — exit 0; Git may report line-ending conversion warnings for modified files.

P24 records configurable provisional fit-out, demand, pricing, staffing, cost, upgrade and equipment-resale values for later M15 review; these are not confirmed balance decisions. No known failing checks remain.

Acceptance: owner accepted M06 on 2026-12-05 and authorized progression to M07.

## M06 acceptance — 2026-12-05

Owner accepted M06 and authorized progression to M07.

## M07 implementation handoff

Implemented persistent workers, drivers and security staff; business assignments; daily payroll with unpaid wage arrears and recovery after dismissal; worker capacity contributions; vehicle condition and paid maintenance; finite supplier stock and business storage limits; own-driver/vehicle and external delivery runs; reservations, cancellation/refunds, delays, partial/lost delivery accounting and exact-once completion. Lease-expiring businesses cannot be left with stranded inbound operations. Save schema 4 migrates to schema 5 while preserving prior cash, property, business, vehicle and clock state. Manager automation and faction hierarchy remain out of scope.

Files added: `src/content/workforce.ts`, `src/engine/workforce.ts`, `tests/unit/workforce.test.ts`. Updated: engine state/types/validation/commands/scheduler; business and personal vehicle systems; M06 business UI plus Personnel and Garage views; schema migration and app metadata; unit, integration, persistence, UI and E2E tests; SIM traceability; `README.md`, `CHANGELOG.md`, `docs/24_DECISION_REGISTER.md`, this file and the M07 brief.

Actual checks:

- `$env:CI='true'; npm run validate` — exit 0. ESLint, formatting, typecheck, 49 unit/UI tests, 18 integration/persistence tests, 1 simulation test, production build, relative-path deployment check and all 11 Playwright E2E tests passed; the runner exited cleanly.
- M07 tests cover hiring and role double booking, payroll posting and unpaid payroll after dismissal, arrears repayment, over-capacity rejection, own driver/vehicle reservations, concurrent double-booking rejection, external supply arrival, cancellation/refund and supplier-stock restoration, partial/lost/delayed fixtures, exact-once settlement, vehicle maintenance validation, M06 save migration to schema 5 and pending-run completion after save reload/virtual offline time.
- Playwright checked Personnel at desktop and 320px headless viewport widths; physical desktop/mobile browser and device smoke was not performed. Coverage was not measured.
- `git diff --check` — exit 0; Git reported only its existing LF-to-CRLF working-copy warnings.

P25 records provisional configurable salaries, capacity, stock, fees, delivery time/outcomes and maintenance values for later balance review. No known failing automated checks remain. M07 was accepted by the owner on 2026-12-05.

## M07 acceptance — 2026-12-05

Owner accepted M07 and authorized progression to M08.

## M08 implementation handoff

Delivered: 26 declarative event definitions, seeded daily eligibility and cooldowns, bounded chains, decision inbox and news, abstract supply incidents, bounded heat and recovery, investigations, temporary closures, fictional counsel/cooperate/contest decisions, and difficulty-specific offline handling. Added Messages, Intelligence and Legal views and schema 5→6 migration. Provisional tuning is recorded as P26; it remains unconfirmed. No tactical gameplay or full politics system was added.

Files added: `src/content/events.ts`, `src/engine/events.ts`, `src/ui/EventApps.tsx`, `tests/unit/events.test.ts`. Updated: game state, scheduler, command routing, business suspension, offline reconciliation, save schema/migration and app metadata; UI and event styles; event, simulation, migration, UI and integration coverage; SIM traceability; `README.md`, `CHANGELOG.md`, `docs/24_DECISION_REGISTER.md`, this file and the M08 brief.

Actual checks:

- `$env:CI='true'; npm run validate` — exit 0. Lint, format, typecheck, 60 unit/UI tests, 19 integration tests, 1 deterministic simulation, production build, deployment artifact checks and 11 Playwright E2E tests passed.
- Event tests cover 26 validated definitions; one-time settlement and duplicate rejection; atomic insufficient-funds rejection; missing-target cancellation; chain bounds and cooldowns; no reroll during resolution; routine offline settlement; Casual/Standard deferral; Ruthless deadlines; Hardcore defaults with recurrence; heat recovery; closure expiry; and another active business continuing to trade.
- Save tests cover schema 5→6 migration; UI tests cover Messages, Intelligence and Legal navigation. `git diff --check` passed with only Git's LF/CRLF conversion warnings.

Manual desktop/mobile interaction and physical-device checks were not performed. Playwright ran headless; UI test coverage is automated. Coverage instrumentation was not run. No known failing checks or blockers remain. M08 was accepted by the owner on 2026-12-05; M09 implementation is complete and awaiting acceptance.

## M08 acceptance — 2026-12-05

Owner accepted M08 and authorized progression to M09.

## M09 implementation handoff

M09 implementation is complete and awaiting owner acceptance. Added four fixed factions with separately booked headquarters assets and treasuries, one formal player affiliation, joining/leaving/founding, configurable founding requirements, rank and standing progression, permission-gated recruitment/assignment/transfers, district assignments, and the Organization app. Player-founded organizations dissolve when their founder leaves; authority and assignments are cleared while treasury funds and personal property remain in their original accounts/ownership. P27 records the provisional founding, reputation, standing and departure defaults. Save schema 6→7 initializes organization records and faction assets while preserving prior game progress.

Files added: src/content/organizations.ts, src/engine/organizations.ts, src/ui/OrganizationApp.tsx, tests/unit/organizations.test.ts. Updated: engine state, types, validation, command routing and job reputation; save schema/migration and app metadata; organization UI routing; migration, integration, UI, E2E and SIM traceability tests; README.md, CHANGELOG.md, docs/24_DECISION_REGISTER.md, this file and the M09 brief.

Actual checks:

- $env:CI='true'; npm run validate — exit 0. ESLint, formatting, typecheck, 67 unit/UI tests, 20 integration tests, 1 deterministic simulation test, production build, relative-path deployment check and all 11 Playwright E2E tests passed.
- M09 tests cover faction ownership and independent asset/treasury accounts, one active affiliation, rejected unauthorized withdrawals and assignments with unchanged state, balanced transfers and standing, founding conditions (cash/reputation/base/contact), leased and owned bases, recruitment, assignment, rank progression, departure/dissolution, retained treasury and personal property, completed-job reputation and schema 6→7 migration.
- git diff --check — exit 0; Git reported its LF-to-CRLF working-copy warnings. Coverage was not measured.
- No manual desktop browser or physical mobile-device smoke was performed. Playwright ran headlessly; the UI test suite exercises Organization navigation and join/leave flows. Responsive behavior beyond automated checks remains unverified.

No known failing automated checks remain. Rival AI and advanced succession were not implemented.

## M09 acceptance — 2026-12-05

Owner accepted M09 and authorized progression to M10.

## M10 implementation handoff — 2026-12-05

M10 implementation is complete and awaiting owner acceptance. Four fixed factions now have separately accounted $15,000 starting treasuries and scheduled seeded utility decisions every six game hours. Rival decisions buy eligible property, establish and fund at most one active business per faction, restock from finite supplier inventory, hold reserves, or close an insolvent business. The same validated property/business operations and balanced ledger are used as for player actions. Rival businesses compete for deterministic integer district demand. Scarcity and owned parcels affect bounded supplier/property prices; district demand drifts by seeded daily increments. Public faction activity and coarse treasury estimates are exposed without exact rival cash. No parcels or factions are spawned.

Added M10 schema 7→8 migration, rival market and runtime modules, faction-owned business accounting, scheduled virtual-clock context, and M10 documentation/traceability. Existing business and lease validators now preserve ended lease history after a parcel changes hands. Event supply-loss accounting posts to the actual business owner's inventory account, including faction businesses. Business arrears shown in the player app are player-owned arrears only. P28 records the provisional M10 starting capital, reserve, decision, supplier, demand and price defaults; none are confirmed balance decisions.

Actual checks:

- `npm run validate` — exit 0: lint, format, typecheck; 76 unit/UI tests; 21 integration/persistence tests; 1 seeded simulation test; production build; deployment artifact check; all 11 Playwright E2E tests.
- The M10 tests check balanced rival opening capital, no-player city changes, stable integer allocation and capacity redistribution, competing faction purchase atomicity, faction access to player-locked districts, bounded scarcity pricing, same-seed replay/different-seed variation, 365 days with no player commands, insolvency closure and faction asset/arrears accounting, and schema 7→8 migration preserving player progress.
- Headless Playwright includes the existing desktop/phone viewport checks and unaffiliated Organization UI coverage for public activity estimates without exact rival treasury display. No manual desktop browser interaction or physical iOS/Android device smoke was performed.
- The 365-day simulation and validation run used seeded virtual time. No live saves or production data were used. `git diff --check` — exit 0; Git emitted only its LF-to-CRLF working-copy warnings.

Limitations: rival starting funds and market tuning are provisional and not playtested. Competition uses the existing fixed parcel and business catalogue; city growth, minor-faction spawning, management automation and advanced influence remain out of scope. UI behavior was verified headlessly, not manually on physical devices. No known failing automated checks remain.

Stop for owner acceptance. If accepted, the next milestone is M11; do not begin it before approval.

## Update after each milestone

Record date, milestone, scope delivered, files changed, actual commands and exit codes/test counts, coverage if measured, manual browser/device checks, failures and limitations, decisions, acceptance status and proposed next step. Keep previous entries or link changelog. Owner acceptance must be explicit.
