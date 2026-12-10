# Changelog

## Unreleased — management worker replacement control

- Management now exposes a per-business control for automatic worker replacement, so owners can stop replacement attempts while keeping the rest of a manager policy active.

## Unreleased — M23 business names and personnel roster

- Businesses can be named at establishment and renamed later. Business, management, personnel, dashboard payroll, and event views use trading names while internal IDs remain stable. Existing saves migrate to deterministic type-and-property names in schema 15.
- Dismissed named candidates no longer return to manual hiring or automatic worker replacement. Personnel groups employment history by candidate, keeps former staff read-only, and preserves individual arrears.

## Unreleased — manager reassignment recovery

- Reassigning a manager now pauses their old business policy and records an owner-attention exception. Management explains when a paused policy has no eligible manager, disables the stale resume action, and applies the selected replacement when resuming.

## Unreleased — save storage recovery

- Retained one full recovery backup per profile instead of three to reduce local browser storage use. Existing older backups are pruned on the next save.
- Added clearer guidance when browser storage is full and when another tab prevents save access.

## Unreleased — M22 business owner withdrawals

- Active player-owned businesses can transfer an entered amount from business cash to personal cash. Withdrawals are ledgered transfers and do not affect business profit or expense reports.

## Unreleased — M21 useful property ownership

- Owned residential properties can be used as the player's home or listed to a predictable or higher-risk NPC tenant. Tenant deposits, rent receipts, arrears and civil rent claims use separate ledger accounts; open claims appear in Legal.
- Added property condition, scheduled wear, paid repairs and seeded rent outcomes. Property cards distinguish current market estimates from book value, and a bounded moving market can produce resale gains or losses. Save schema 13 migrates to 14 with owned properties in sound condition.

## Unreleased — M20 actionable dashboard

- Completed First steps now leave the dashboard, and the duplicate Contacts snapshot is removed. Needs attention links pending decisions, open management exceptions, and active investigations to their apps; player-owned development projects show completion time.
- Replaced Home and expenses with Cash outlook: tracked arrears, difficulty-adjusted daily home costs, known scheduled payments in the next 24 game hours, and average personal cash received over up to seven full game days. Income history excludes loans, transfers, refunds, and asset sales; business payroll identifies its business-funds source.

## Unreleased — M19 actionable navigation badges

- Added live counts for current job offers, pending event decisions, unowned vehicles, open management exceptions, and active investigations. Zero counts stay hidden, values display up to `99+`, and assistive technology receives the full count and meaning.

## Unreleased — M18 rival premises on lower difficulties

- On Casual and Standard, players can lease eligible vacant premises owned by active rival factions. Rival ownership and purchase restrictions remain in place; Ruthless and Hardcore continue to block the route.
- Rent collections, arrears payments, and deposit offsets credit the owning faction's treasury through balanced ledger entries. Expired leases restore lease availability only while the faction remains active and the premises are still vacant.

## Unreleased — M17 property and business availability

- Property listings explain unavailable sale/lease actions, show known rival faction owners by name, and distinguish unlisted property from tenant or business occupancy.
- The Business Exchange explains why undeveloped or incompatible properties have no business option, shows a construction completion day, and offers business types after development changes the lot to commercial.

## Unreleased — 1.0.0 release candidate

- Prepared app version 1.0.0 with save schema 13 and a production project-path smoke test covering hashed assets, manifest parity, console errors and narrow-screen overflow.
- Added M14 schema 12 import coverage, mobile offline-return coverage, Archives table styling, and release-wide test coverage reporting. Public deployment remains pending explicit owner approval.
- Raised engine coverage to 86.38% lines and 80.01% branches with deterministic boundary suites. Fixed ledger validation to reject duplicate request IDs inside a single transaction batch.

## Unreleased — M15 retention, simulation and mobile verification

- Reduced engine journal/request-ID copy overhead, added bounded 30-day detailed-ledger retention with monthly archive summaries, preserved durable campaign/loan references, and added schema 12→13 migration plus an Archives view.
- Added seeded full simulation audits, long-horizon save import/export stress, deterministic replay checks and responsive Archives navigation. The archive policy and request-ID reuse window are recorded as proposed P33 for owner review.

## Unreleased — M14 advanced content and finance

- Added the approved garage and bar businesses, box truck upgrade, expanded financial reporting, loan contacts, and three new events.
- Added bounded player loans with scheduled monthly interest and principal, non-compounding arrears, and save schema 11→12 migration.

## Unreleased — M13 campaign and long-term goals

- Added nine sequential campaign chapters with independent, business and faction alternatives, daily virtual-time reviews, durable achievements, contact arcs and one-time ledgered chapter rewards. Campaign completion leaves the sandbox open.
- Added current-goal dashboard guidance and Campaign/Rankings apps. City rankings use estimated wealth bands and visible holdings/influence while keeping rival cash balances private. Save schema 10 migrates to schema 11.

## Unreleased — M12 earned delegation and automation

- Added supervisor, business manager and division manager roles; six-hour virtual management reviews; bounded reorder, equipment repair, worker replacement and price policies with daily budgets; and deduplicated owner attention exceptions.
- Added a management by exception dashboard with division views, owner pause controls and manager replacement. Existing business lifecycle, payroll and supplier accounting remain the settlement path; save schema 9 migrates to schema 10.

## Unreleased — M11 territory and development

- Added daily district influence scores and normalized shares, dominance and contested states, bounded seeded minor faction emergence and ledger-funded upkeep/collapse, faction relationships, and dispute-aware event eligibility.
- Added three fixed development parcels with escrowed construction, ownership and occupancy safeguards, commercial completion, bounded population growth, and accessible map overlays. Save schema 8 migrates to schema 9.

## GitHub Pages deployment maintenance

- Updated the manual Pages workflow to deploy the validated `dist` artifact through the `github-pages` environment, and upgraded the Pages artifact action to a Node 24-compatible release.
- Extended the build artifact check to reject Vite's unbuilt `/src/main.tsx` development entrypoint.

## M07 — Crew and logistics

- Added persistent worker, driver and security recruitment, business assignment, daily payroll, arrears and dismissal.
- Added condition and paid maintenance for owned vehicles, plus reserved own-driver/vehicle or external supply runs with finite supplier inventory, storage limits, cancellation and seeded delivery outcomes.
- Added the Personnel view, vehicle maintenance controls and business supply logistics controls. Save schema 5 migrates schema 4 saves while preserving existing progress.

## M08 — Events and police pressure

- Added a seeded declarative event system with 26 event definitions, eligibility cooldowns, bounded follow-up events, a decision inbox and city news.
- Added abstract heat, investigations, temporary business closures, fictional legal/corruption options and difficulty-specific offline outcomes. Save schema 6 migrates schema 5 saves while preserving existing progress.
- Added Messages, Intelligence and Legal views and coverage for event outcomes, difficulty rules, recovery and stale targets.

## M09 — Organizations and membership

- Added four fixed factions with separately accounted headquarters and treasuries, formal membership and departure, player-founded organizations, rank standing, permissions and district assignments.
- Added organization transfers to the balanced ledger, founding requirements and reputation progress, an Organization app and schema 6→7 migration.

## M10 — Rival AI and markets

- Activated four persistent faction economies with funded treasuries, scheduled utility decisions, property purchases, business operations, working capital, finite supply and insolvency closure through validated engine commands.
- Added seeded district demand and price indexes, deterministic integer demand allocation, public faction activity and estimated treasury displays, and schema 7→8 migration.
- Fixed historical landlord validation after a lease ends and inventory accounting for faction businesses affected by events or closure. No new properties or minor factions are spawned.

## Unreleased — M00 foundation

- Added a strict TypeScript React/Vite project with Zustand, version metadata, relative hashed production assets and a small accessible VICE-NET shell.
- Added pinned Node/npm tooling, Vitest and Playwright smoke suites, lint/format/typecheck scripts, CI validation, and a Pages artifact workflow that does not deploy.
- Added build checks for project-subpath paths, hashed assets and version metadata, plus a same-origin SVG favicon. No game simulation or persistence is implemented.

## Unreleased — M01 simulation foundation

- Added deterministic versioned RNG, safe-cents accounts and balanced journal, validated transfers, scheduled credits, stable virtual-time ordering, and state validation.
- Added replay, atomic-rejection, seeded property and bounded simulation tests. Persistence and game content remain out of scope.

## Unreleased — M02 clock and persistence foundation

- Added capped offline clock reconciliation, fractional carry, rollback handling, versioned local profile saves, migrations, backup/recovery, import/export preparation, and exclusive writer coordination.
- Added clock and persistence tests. No profile UI or business operations are included.

## Unreleased — M03 VICE-NET and profiles

- Added local profile creation, selection and confirmed deletion; a responsive VICE-NET dashboard, navigation and settings; and fresh-slot save import/export with preview.
- Added offline return summaries, same-origin update notices with save-before-reload, periodic clock checkpoints, and clear storage error/read-only states. Future game apps remain locked until implemented.
- Added UI/E2E coverage for profiles, saves, update flow, storage failures, deletion confirmation, keyboard access and required viewport widths.

## Unreleased — M04 personal economy

- Added difficulty-based starting cash, seeded rotating job offers and contact names, timed personal work with exactly-once journal settlement, transport purchases, housing choices, daily expenses and recoverable arrears.
- Added dashboard onboarding goals and Classifieds, Contacts, Garage and Banking apps. Existing M03 saves migrate to schema 2 while preserving their cash balance.
- Added deterministic engine, migration, UI and E2E coverage for work, expenses, transport and responsive navigation.

## Unreleased — M05 city and property market

- Added the fixed 12-district San Palmera map, 24 named properties, three initially accessible districts, and map/list navigation.
- Added validated property purchase and sale, tenant-preserving ownership transfer, leases, daily rent income and obligations, arrears recovery, refundable deposits and lease expiry.
- Migrates M04 schema 2 saves to schema 3 while preserving the existing personal economy; added responsive and keyboard-accessible property UI with engine, migration, UI and E2E coverage.

## Unreleased — M06 operating businesses

- Added trading stalls, laundromats and pawn shops with eligible owned/leased premises, separate business cash, manual supply orders, stock use, price controls, simplified owner staffing, upgrades and business closure or sale.
- Added deterministic hourly trading against finite district demand, operating costs and arrears, inventory/COGS and business P&L ledger entries, and automatic closure when a leased unit expires.
- Migrates M05 schema 3 saves to schema 4; added lifecycle, demand, ledger, migration, responsive UI and save/reload integration coverage.

## Documentation baseline

- Initial project starter covering the agreed vision, technical design, provisional balancing and M00–M16 work briefs.
