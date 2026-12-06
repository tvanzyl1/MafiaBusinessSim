# M20 — Actionable dashboard refresh

Status: accepted by the owner on 2026-12-06.

## Read first

[AGENTS.md](../AGENTS.md), [README](../README.md), [development status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [design bible](../docs/01_GAME_DESIGN_BIBLE.md), [game rules](../docs/02_GAME_RULES.md), [UI and visual identity](../docs/15_UI_AND_VISUAL_IDENTITY.md), [technical architecture](../docs/16_TECHNICAL_ARCHITECTURE.md), [testing strategy](../docs/20_TEST_STRATEGY.md), and the accepted [M19 brief](M19_ACTIONABLE_APPLICATION_BADGES.md).

## Problem statement

The dashboard currently keeps the three-item First steps checklist after all goals are complete, lists only the first three contacts in a separate Contacts card, and shows current personal arrears without upcoming obligations or recent income context. City Desk is useful for showing active work and should remain prominent. The refresh should make the dashboard a concise view of current work, actionable attention, property development, and near-term finances.

## Proposed implementation

### Onboarding and contacts

- Keep First steps while at least one of its three goals is incomplete. Show incomplete goals and progress; do not keep a completed checklist on the dashboard. The full onboarding history does not need to be persisted or moved.
- Remove the standalone Contacts card. Contacts remains available in its app, which already contains the full roster and contact progression. Do not replace the card with another static copy of the roster.

### City Desk and active work

- Keep City Desk as the detailed in-progress view, including active work and remaining game time.
- Avoid repeating the same job title in the summary row. Prefer changing the summary statistic to an active-operation count if it can accurately include the supported operation types; otherwise remove the duplicate summary item and retain City Desk.

### Needs attention

- Add a compact Needs attention card derived from current game state. Include pending event decisions, open management exceptions, and active investigations; do not include city news or resolved items.
- Show the item and the application where it can be handled. Sort decisions with deadlines by nearest due time, then other actionable items; show a bounded number with a link to the relevant app for the rest.
- When there is nothing to act on, show the concise all-clear state: “All clear. Nothing needs a response right now.”
- Do not add a second notification store or acknowledgement/read state. Existing M19 application badges remain the navigation-level counts.

### Property development

- Show player-owned development projects with `building` status, property name, and remaining game time or completion day. Link to Properties.
- Hide the card when the player has no active development project. Exclude rival-owned, completed, or otherwise non-actionable projects.

### Cash outlook

- Replace Home and expenses with a Cash outlook card that keeps current arrears visible and adds fixed daily personal costs and known scheduled obligations due in the next 24 game hours.
- Use the same housing and difficulty calculations as daily rent/living settlement. For scheduled obligations, include supported fixed tasks such as personal expenses, property rent, payroll, and loan installments. Label the window; do not imply that variable business operating costs are fixed or fully forecast.
- Add a historical average of personal cash income across up to the previous seven fully elapsed game days, including zero-income days. Exclude loans, internal transfers, refunds, asset sales, and other non-income balance movements. Label the exact number of elapsed days used and do not present the average as a forecast. When there is no full day of history, explain that the average is not available yet.
- Reuse or extract deterministic financial projection helpers where settlement calculations are needed; do not maintain UI-only copies of engine payment rules. Keep all amounts as integer cents until formatting.

These calculation windows and labels are proposed defaults for this plan, not confirmed balance or financial decisions.

## Acceptance and required tests

- First steps appears while onboarding goals remain and is absent when all three are complete.
- The Contacts card is gone; the Contacts application and its existing roster/progression remain available.
- Needs attention includes pending decisions, open management exceptions, and active investigations; it excludes news and resolved records, orders deadlines correctly, and links to the correct app.
- Property development includes only the player's building projects, identifies each property and remaining time, links to Properties, and hides when no project is active.
- Cash outlook matches settlement calculations for rent/living across difficulties and matches scheduled obligation state at due-time boundaries. It preserves arrears and uses a seven-completed-day historical window with zero days included; loan, transfer, refund and asset-sale credits do not inflate income.
- Incomplete history, no obligations, no attention items, and no development projects have clear empty/early-save states.
- Keyboard access, descriptive labels, reduced motion, contrast, and no horizontal overflow at 320 px remain usable. Preserve existing navigation badges and SIM-020.
- Add selector/unit and UI tests for the projection boundaries, plus Playwright dashboard coverage at desktop and 320 px. Preserve all prior tests and run relevant regressions plus `npm run validate`.
- Do not add persisted dashboard state or a save schema migration unless implementation demonstrates a requirement that cannot be met by deterministic derivation; any such material change requires a revised plan and approval.

## Scope boundary

No changes to campaign objectives, contact/job unlock rules, event or financial simulation rules, notification tracking, app navigation/badge counts, or rival behavior. No speculative business-income forecast. Do not change the campaign goal card except for responsive layout needed to fit the revised dashboard.

## Handoff

The owner accepted M20 and reports it was manually committed, pushed, validated, and deployed to GitHub Pages. See [DEVELOPMENT_STATUS.md](../DEVELOPMENT_STATUS.md) for automated checks, responsive verification, and limitations. No next milestone is scoped.
