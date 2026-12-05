# M06 — First operating businesses

Status: accepted by owner on 2026-12-05. Prerequisite: M05 accepted by owner on 2026-12-05.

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

Implementation and validation are complete; see [DEVELOPMENT_STATUS.md](../DEVELOPMENT_STATUS.md) for actual checks, scope and unverified physical smoke. P24 contains provisional configurable tuning. Owner accepted M06 on 2026-12-05 and authorized M07.
