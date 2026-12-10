# 21 — Sequential implementation plan

Owner approves each milestone. Read individual work briefs. Do not implement later features simply because their schemas are described. Add minimal cross-cutting contracts needed for current work and extend safely. Every milestone updates status/changelog, verifies relevant prior suites, runs validate and reports manual checks, limitations and decisions. Milestone scope is delivery authority; approved product decisions and invariants remain binding.

| Milestone | Scope                                                         | Release stage       |
| --------- | ------------------------------------------------------------- | ------------------- |
| M00       | Repo, tooling, test/CI, build versioning foundation           | technical prototype |
| M01       | Core state, commands, ledger, RNG, scheduler foundation       | technical prototype |
| M02       | Clock, offline catch-up, saves, migrations, profile storage   | technical prototype |
| M03       | VICE-NET shell, local profiles, dashboard/navigation          | technical prototype |
| M04       | Jobs, contacts, vehicles, personal expenses                   | first playable      |
| M05       | Fixed map, properties, occupancy/leases                       | first playable      |
| M06       | First three businesses, trade, inventory, expenses            | first playable      |
| M07       | Employees, resource reservations, logistics/supply operations | alpha               |
| M08       | Events, police, risks, difficulty consequences                | alpha               |
| M09       | Organisations, affiliation, rank, ownership permissions       | alpha               |
| M10       | Rival AI, finite competitive markets                          | beta                |
| M11       | Influence, relationships, development, emerging factions      | beta                |
| M12       | Managers, hierarchy, automation                               | beta                |
| M13       | Campaign, story arcs, achievements/rankings                   | beta                |
| M14       | More businesses, financing, advanced content                  | release candidate   |
| M15       | Balancing, stress tests, optimisation, mobile                 | release candidate   |
| M16       | Release audit, approved production deployment                 | 1.0                 |
| M17       | Explain unavailable property actions and business eligibility | release maintenance |
| M18       | Lease eligible rival-owned premises on Casual/Standard only   | release maintenance |
| M19       | Add actionable badges to the application navigation           | release maintenance |
| M20       | Refresh dashboard for onboarding, attention, development and cash outlook | release maintenance |
| M21       | Make owned properties useful: residence, rentals, maintenance and a moving asset market | release maintenance |
| M22       | Player-initiated withdrawals from active player-owned businesses | release maintenance |
| M23       | Business trading names and personnel roster integrity | release maintenance |

First playable M06 scope: 3 accessible districts (all 12 visible if map ready), 20–30 properties, 10 jobs, 5 contacts, 3 vehicles, 3 business types, 4 property types, basic onboarding. Full crew/25-event catalogue later M07–08; initial rivals static until M10; do not describe early build as full living city. Alpha 3 crew roles, supply runs, 25 eligible events, membership/founding. Beta dynamic 4 major factions plus seeded minor, full map/territory/automation/campaign. Full target 150–250 properties, 25+ business types, 50+ jobs/contacts, 300+ events are aspirational expansion targets, not hard 1.0 quotas. M14 content scope owner-approved. Release scope and numerical tuning reviewed in M15.

M17–M19 scopes were approved for planning on 2026-12-06. M17–M20 are accepted. The owner authorized M20 implementation on 2026-12-06; its scope is recorded in [M20](../milestones/M20_DASHBOARD_REFRESH.md). The owner authorized M21 implementation on 2026-12-06; its scope is recorded in [M21](../milestones/M21_PROPERTY_OWNERSHIP.md). The owner authorized M22 implementation on 2026-12-08 and accepted it on 2026-12-10; its scope is recorded in [M22](../milestones/M22_BUSINESS_WITHDRAWALS.md). The owner authorized M23 on 2026-12-10; its scope is recorded in [M23](../milestones/M23_BUSINESS_NAMING_AND_PERSONNEL.md).
