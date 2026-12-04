# M09 — Affiliation, founding and authority

Status: not started. Prerequisite: M08 accepted by owner.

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

Update DEVELOPMENT_STATUS.md and CHANGELOG.md, record material decisions and any unverified items. Report files changed, commands/results, acceptance checklist, known defects and next action. Stop and request owner acceptance; do not start the next milestone. Next: M10, only after owner acceptance.
