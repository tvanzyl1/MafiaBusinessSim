# M19 — Actionable application badges

Status: implementation complete on 2026-12-06; awaiting owner acceptance. M18 was accepted before implementation began.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [15_UI_AND_VISUAL_IDENTITY](../docs/15_UI_AND_VISUAL_IDENTITY.md), [16_TECHNICAL_ARCHITECTURE](../docs/16_TECHNICAL_ARCHITECTURE.md), [20_TEST_STRATEGY](../docs/20_TEST_STRATEGY.md), and the accepted M17/M18 briefs.

## Implement

Add a small numeric badge to the matching application button in the VICE-NET left navigation. Derive counts from the current committed game state; do not keep a second persisted badge count or add read/unread state.

| Application | Count |
| --- | --- |
| Classifieds | Current rotating job offers; exclude guaranteed fallback work. |
| Messages | Pending event decisions that need a response. Do not count city news because it has no read tracking. |
| Garage | Vehicle definitions that are unlocked and not owned. Current catalogue definitions have no lock state, so count all unowned vehicles until explicit unlock rules exist. Do not filter by affordability. |
| Management | Open management exceptions needing owner review. |
| Legal | Active investigations. |

Hide the badge when its count is zero. Display counts up to 99 and use `99+` above that. Preserve the app name and expose a combined accessible name that includes the count (for example, “Messages, 2 decisions waiting”). The badge is informational; the navigation button remains the sole interactive target. Use a visible text/shape treatment that does not rely on color alone and remains legible at the supported narrow viewport.

## Acceptance and required tests

- Each count matches the corresponding state collection and excludes the specified non-actionable items.
- Badges appear/disappear and update when offers refresh, decisions resolve, vehicles are purchased/unlocked, management exceptions are reviewed, and investigations resolve.
- Zero is hidden; 1, 99 and 100 exercise singular/count formatting, cap behavior and accessible names.
- Classifieds never counts fallback work; Messages never counts city news; Garage does not count owned or locked vehicles; Management and Legal ignore resolved records.
- Keyboard navigation, accessible names, contrast, responsive layout at 320 px, and reduced-motion behavior remain usable.
- No persisted notification state, schema migration, or domain mutation is introduced. Existing save fixtures remain compatible.
- Add UI/component coverage and Playwright navigation coverage; preserve SIM-020 and run relevant regressions plus `npm run validate`.

## Scope boundary

No unread-news tracking, notification history, toast system, sound, push notification, badge acknowledgment workflow, new unlock rules, or gameplay changes. Do not start M19 before M18 is accepted.

## Handoff

Implementation and automated validation are complete; awaiting owner acceptance. See [DEVELOPMENT_STATUS.md](../DEVELOPMENT_STATUS.md) for exact checks, responsive/accessibility coverage and limitations. Stop for owner acceptance.
