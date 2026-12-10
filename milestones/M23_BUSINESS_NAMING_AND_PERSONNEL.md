# M23 — Business naming and personnel roster integrity (proposed)

Status: implementation complete; awaiting owner acceptance. Owner authorized M23 on 2026-12-10.

## Evidence and goal

The Businesses screen uses catalogue names, but Management labels businesses with internal IDs such as `business-000001`, and Personnel's assignment selector shows catalogue IDs such as `business.laundromat`. Add durable trading names and use them consistently in player-facing business references.

The Personnel screen retains dismissed employment records, which is useful history. However, manual recruitment and Management's automatic replacement both consider only active employees when deciding whether a candidate definition has already been hired. After dismissal, a candidate can therefore reappear in the hiring pool and be created and assigned again. This produces repeated employee records with the same character name. Dismissed records also show an enabled-looking assignment selector even though the engine rejects assignment commands for dismissed staff.

## Proposed scope

- Add a player-editable trading name to each business, separate from its immutable business ID and catalogue type. Allow naming when establishing a business and renaming an active player-owned business later.
- Default existing businesses to a readable name derived from business type and property name. Trim whitespace; require 1–40 characters; allow equal names across separate businesses.
- Show the trading name in Businesses, Management, Personnel assignment options and other player-facing business labels. Keep stable IDs in commands, account IDs, saves' references and diagnostics where appropriate.
- Add a validated rename command. Invalid names, missing businesses, inactive/sold businesses and businesses the player does not own reject atomically.
- Prevent manual recruitment and automatic replacement from reusing a candidate definition already represented by any employment record, including a dismissed one. Dismissal remains terminal in M23; a future rehire feature would need an explicit lifecycle decision.
- Keep dismissed records in Personnel history, mark them as former staff and render their assignment as read-only. Group repeated legacy records for the same candidate so the roster does not present them as separate people; preserve each employment record and its payroll-arrears balance in the history detail.
- Existing saves with repeated employment records retain those records. M23 does not silently delete history, clear arrears, or change a current assignment as part of migration.
- Introduce save schema 15 for business names and migrate schema 14 saves with deterministic default names. Preserve all earlier migration fixtures.

## Boundaries

- No organisation/faction business renaming, rival business names, custom business logos or naming costs.
- No employee rehire action, new candidate catalogue, role changes, or employment contract redesign.
- Do not change payroll, dismissal arrears, manager permissions or replacement budgets beyond candidate eligibility and dismissed-record presentation.
- Confirmed scope is recorded as C29 in the decision register.

## Acceptance criteria and required tests

- New and existing businesses receive a readable initial trading name; valid renames persist after save/reload and appear consistently in all scoped UI references.
- Whitespace-only, empty, overlong, unauthorized, missing and inactive-business rename requests reject atomically without changing revision, request IDs, journal or state.
- A dismissed candidate cannot be manually recruited again and is never selected by automatic worker replacement.
- With automatic replacement enabled, dismissing a worker does not resurrect that worker; the system selects a different eligible active unassigned worker or never-hired candidate, or records the existing bounded replacement exception when none is eligible.
- Dismissed personnel are read-only in assignment controls. Existing duplicate employment records remain accessible as grouped history with their individual arrears intact.
- Schema 14→15 migration produces deterministic names and preserves employee records, assignments, arrears, manager policies, business accounts, journal and applied request IDs.
- Add regression coverage for dismissal followed by management review across multiple days and save/reload. Preserve all prior assertions and fixtures.
- Update `tests/README.md`, `CHANGELOG.md`, `README.md`, `DEVELOPMENT_STATUS.md`, and this brief when implementation is approved and completed. Run relevant suites and `npm run validate`; report actual results and manual checks.

## Handoff

Implemented editable business trading names, schema 14→15 migration, consistent player-facing labels, permanent candidate dismissal, automatic replacement filtering, and grouped employment history.

Validation: `npm run validate` passed: lint, format, strict typecheck, 167 unit/UI tests, 28 integration/persistence tests, 2 simulation tests, production build, deployment artifact checks, project-path smoke, and 20 Playwright E2E tests. Build output remains above Vite's 500 kB chunk warning at 598.77 kB. Manual in-browser and physical-device checks were not performed.

Stop for owner acceptance before progressing to a later milestone.
