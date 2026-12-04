# M06 — First operating businesses

Status: not started. Prerequisite: M05 accepted by owner.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [05_ECONOMY_AND_FINANCE](../docs/05_ECONOMY_AND_FINANCE.md), [07_PROPERTY_AND_BUSINESSES](../docs/07_PROPERTY_AND_BUSINESSES.md), [08_INVENTORY_AND_LOGISTICS](../docs/08_INVENTORY_AND_LOGISTICS.md), [15_UI_AND_VISUAL_IDENTITY](../docs/15_UI_AND_VISUAL_IDENTITY.md), [18_CONTENT_SCHEMAS](../docs/18_CONTENT_SCHEMAS.md), [23_BALANCING_GUIDELINES](../docs/23_BALANCING_GUIDELINES.md).

## Implement

Implement trading stall, laundromat and pawn shop; fit-out on eligible owned/leased units, business lifecycle, hourly trade, opening hours, stock usage and costs, manual supply purchase, simplified staffing abstraction and fixed finite demand. Business UI, pricing, upgrades as scoped, ledger/report views. Keep staffing compatible with M07.

## Acceptance and required tests

End-to-end earn→buy/lease→establish→trade→save/reload; midnight, stockout, closure, expenses, constrained demand, sale and asset accounting; cash/COGS/P&L reconcile; offline stock depletion correct.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

No full crew/manager logistics or dynamic AI. First playable release for owner review.

## Handoff

Update DEVELOPMENT_STATUS.md and CHANGELOG.md, record material decisions and any unverified items. Report files changed, commands/results, acceptance checklist, known defects and next action. Stop and request owner acceptance; do not start the next milestone. Next: M07, only after owner acceptance.
