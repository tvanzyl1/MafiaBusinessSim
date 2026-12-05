# M13 — Branching campaign and long-term goals

Status: implementation complete; awaiting owner acceptance. Prerequisite: M12 accepted by owner on 2026-12-05.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [03_PLAYER_PROGRESSION](../docs/03_PLAYER_PROGRESSION.md), [10_ORGANISATIONS_AND_FACTIONS](../docs/10_ORGANISATIONS_AND_FACTIONS.md), [13_EVENT_SYSTEM](../docs/13_EVENT_SYSTEM.md), [14_CAMPAIGN_AND_ACHIEVEMENTS](../docs/14_CAMPAIGN_AND_ACHIEVEMENTS.md), [15_UI_AND_VISUAL_IDENTITY](../docs/15_UI_AND_VISUAL_IDENTITY.md).

## Implement

Implement objective predicate/reward engine, alternative paths, Chapters I–IX guidance, contact arcs, achievements and simulated city rankings. Show progress and unlocked capabilities, keep sandbox open after final goal.

## Acceptance and required tests

Multiple career routes viable; rewards once across save/reload; completion order/dependency rules, historical milestones; sustained influence timing; no mandatory criminal path or forced disaster; sandbox continues; rival rankings use estimates.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

No online leaderboard or additional cities.

## Handoff

Update DEVELOPMENT_STATUS.md and CHANGELOG.md, record material decisions and any unverified items. Report files changed, commands/results, acceptance checklist, known defects and next action. Stop and request owner acceptance; do not start the next milestone. Next: M14, only after owner acceptance.
