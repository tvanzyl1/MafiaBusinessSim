# M08 — Risk, event decisions and difficulty

Status: not started. Prerequisite: M07 accepted by owner.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [04_TIME_AND_OFFLINE_SIMULATION](../docs/04_TIME_AND_OFFLINE_SIMULATION.md), [12_POLICE_AND_RISK](../docs/12_POLICE_AND_RISK.md), [13_EVENT_SYSTEM](../docs/13_EVENT_SYSTEM.md), [18_CONTENT_SCHEMAS](../docs/18_CONTENT_SCHEMAS.md), [23_BALANCING_GUIDELINES](../docs/23_BALANCING_GUIDELINES.md).

## Implement

Implement declarative event engine, eligibility/cooldown, decision inbox, abstract supply incidents and police heat/investigations/closures, fictional corruption options, difficulty consequences and recovery. Aim for 25 eligible event definitions; defer faction-dependent content until systems exist, record count. Add news and offline decision handling.

## Acceptance and required tests

Event resolution once, rejected option atomic, chain bounds, target removed, no rerolls, routine offline effects and critical deferral in Casual/Standard; Ruthless deadlines, Hardcore default; heat bounds and recovery; unaffected city continues.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

No tactical gameplay, real-world criminal guidance or complete politics system.

## Handoff

Update DEVELOPMENT_STATUS.md and CHANGELOG.md, record material decisions and any unverified items. Report files changed, commands/results, acceptance checklist, known defects and next action. Stop and request owner acceptance; do not start the next milestone. Next: M09, only after owner acceptance.
