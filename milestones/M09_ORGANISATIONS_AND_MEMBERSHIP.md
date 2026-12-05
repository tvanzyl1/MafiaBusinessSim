# M09 — Affiliation, founding and authority

Status: implementation complete; awaiting owner acceptance. Prerequisite: M08 accepted by owner on 2026-12-05.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [03_PLAYER_PROGRESSION](../docs/03_PLAYER_PROGRESSION.md), [05_ECONOMY_AND_FINANCE](../docs/05_ECONOMY_AND_FINANCE.md), [10_ORGANISATIONS_AND_FACTIONS](../docs/10_ORGANISATIONS_AND_FACTIONS.md), [12_POLICE_AND_RISK](../docs/12_POLICE_AND_RISK.md), [17_DOMAIN_MODELS](../docs/17_DOMAIN_MODELS.md), [24_DECISION_REGISTER](../docs/24_DECISION_REGISTER.md).

## Implement

Add fixed major factions, player joining/leaving/founding, basic ranks and faction assignments, permissions and separate assets/accounts. Founding criteria configurable; departure removes authority and resolves obligations. Basic relationship changes and organisation dashboard. Review leadership succession rules before implementing advanced boss promotion.

## Acceptance and required tests

Founding conditions, one formal affiliation, permission rejection, faction vs personal assets, transfer ledger, departure and pending assignments, rank progression basic; no automatic faction ownership on resignation.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

No autonomous rival strategy until M10; advanced succession not assumed approved.

## Handoff

Implemented the organization engine, independent treasury and faction property accounts, founding and affiliation flows, permissions, standing/ranks, district assignments, and the Organization app. The DEVELOPMENT_STATUS.md handoff records changed areas, test commands/counts, unverified manual checks, P27 defaults, and remaining scope boundaries. npm run validate passed with 67 unit/UI, 20 integration, 1 simulation and 11 E2E tests; git diff --check passed. Manual desktop/mobile interaction was not performed. No known failing checks remain. Stop for owner acceptance; do not start M10 until accepted.
