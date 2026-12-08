# M22 — Business owner withdrawals

Status: implementation complete; awaiting owner acceptance. Scope authorized on 2026-12-08.

## Read first

[AGENTS.md](../AGENTS.md), [README](../README.md), [development status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [design bible](../docs/01_GAME_DESIGN_BIBLE.md), [game rules](../docs/02_GAME_RULES.md), [economy and finance](../docs/05_ECONOMY_AND_FINANCE.md), [property and businesses](../docs/07_PROPERTY_AND_BUSINESSES.md), [domain models](../docs/17_DOMAIN_MODELS.md), [save system](../docs/19_SAVE_SYSTEM.md), [UI and visual identity](../docs/15_UI_AND_VISUAL_IDENTITY.md), [technical architecture](../docs/16_TECHNICAL_ARCHITECTURE.md), and [testing strategy](../docs/20_TEST_STRATEGY.md).

## Goal

Let the player move an amount of available cash from an active, player-owned business to personal cash on demand. Treat this strictly as an internal transfer, not salary, business expense, revenue, borrowing or profit distribution.

## Scope

- Add an amount input and a clearly labeled withdrawal action to each active player-owned business in Businesses. Show current business cash and disable invalid or unaffordable withdrawals.
- Add a validated engine command that requires a positive safe integer-cent amount, an active player-owned business, sufficient business cash, and a safe personal cash balance after the transfer.
- Post a balanced ledger transaction debiting the business cash account and crediting personal cash. Use a distinct withdrawal cause and preserve both account histories.
- Keep cash balances nonnegative. Reject invalid, over-balance and overflow cases atomically, with no journal or request-ID change.
- Keep business profit and expense reporting unchanged; personal cash outlook must continue to exclude transfers.
- Preserve existing save schema unless implementation evidence shows a persisted-state change is required. No withdrawal configuration is persisted.

## Boundaries

- No recurring owner salary, automatic withdrawal, ad hoc withdrawals by managers, or withdrawal from faction-owned businesses.
- Do not add an enforced working-capital reserve or restrict withdrawals beyond current available business cash.
- Do not change clock, offline catch-up or difficulty behavior. The proposed one-hour offline cap has been discarded; existing difficulty-specific clock settings remain unchanged.

## Acceptance criteria and required tests

- A valid withdrawal moves exactly the requested cents from the selected player-owned business to personal cash and creates one balanced ledger transaction.
- Zero, negative, unsafe, over-balance, missing-account, inactive-business, faction-owned and personal-balance-overflow cases reject atomically.
- Duplicate request IDs cannot withdraw twice; the transfer is excluded from business profit and personal-income summaries.
- Businesses UI displays the amount input, available business cash and a disabled reason or disabled action when the amount is invalid or unavailable; the interaction works at 320 px and by keyboard.
- No save schema migration is needed unless persisted state actually changes; preserve all previous save fixtures and assertions.
- Update `tests/README.md`, `CHANGELOG.md`, `README.md`, `DEVELOPMENT_STATUS.md`, and this brief. Run relevant regression suites and `npm run validate`; record actual results and manual checks. Do not commit, push or deploy without explicit authorization.

## Handoff

M22 implementation and automated validation are complete. See [development status](../DEVELOPMENT_STATUS.md) for exact results and unverified checks. Stop here for owner acceptance before any later milestone.
