# M12 — Earned delegation and management by exception

Status: implementation complete; awaiting owner acceptance. M11 accepted by owner on 2026-12-05.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [05_ECONOMY_AND_FINANCE](../docs/05_ECONOMY_AND_FINANCE.md), [08_INVENTORY_AND_LOGISTICS](../docs/08_INVENTORY_AND_LOGISTICS.md), [09_EMPLOYEES_AND_AUTOMATION](../docs/09_EMPLOYEES_AND_AUTOMATION.md), [10_ORGANISATIONS_AND_FACTIONS](../docs/10_ORGANISATIONS_AND_FACTIONS.md), [15_UI_AND_VISUAL_IDENTITY](../docs/15_UI_AND_VISUAL_IDENTITY.md).

## Implement

Add supervisor repeat queues, business managers and division roles; policies for reorder, repair, replacement, pricing bounds and budget. Integrate exceptions, daily spending/reservation accounting, permissions and owner overrides. Build executive status dashboard.

## Acceptance and required tests

Automated supply chain runs offline; concurrent commitments cannot exceed budget; insufficient funds creates exception, no runaway retry; manager replacement/override; no unauthorised sales or loans; 20-business dashboard usable.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

Do not add autonomous unlimited purchases or speculative full hierarchy beyond scoped roles.

## Handoff

Update DEVELOPMENT_STATUS.md and CHANGELOG.md, record material decisions and any unverified items. Report files changed, commands/results, acceptance checklist, known defects and next action. Stop and request owner acceptance; do not start the next milestone. Next: M13, only after owner acceptance.
