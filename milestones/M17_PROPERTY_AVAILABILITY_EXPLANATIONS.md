# M17 — Explain unavailable property and business options

Status: implementation complete; awaiting owner acceptance on 2026-12-06. M16 is accepted. M18 depends on M17 acceptance.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), [07_PROPERTY_AND_BUSINESSES](../docs/07_PROPERTY_AND_BUSINESSES.md), [10_ORGANISATIONS_AND_FACTIONS](../docs/10_ORGANISATIONS_AND_FACTIONS.md), [11_RIVAL_AI](../docs/11_RIVAL_AI.md), [15_UI_AND_VISUAL_IDENTITY](../docs/15_UI_AND_VISUAL_IDENTITY.md), [16_TECHNICAL_ARCHITECTURE](../docs/16_TECHNICAL_ARCHITECTURE.md), and [20_TEST_STRATEGY](../docs/20_TEST_STRATEGY.md).

## Implement

Explain every property card's unavailable buy/lease actions. Distinguish properties that are not listed, currently occupied, unavailable due to district access, and owned by the player. Show a rival faction's public name when it owns a property; do not label a known faction simply as a private owner. Keep listing, ownership, rent, and rival purchasing behavior unchanged in M17. Do not add purchase or negotiation controls for rival assets.

Explain why the Business Exchange offers no business type for a selected property. In particular, an owned but undeveloped development site is not yet a commercial property and cannot host a business. If construction is underway, show the completion day; after completion, use the developed property type to populate compatible options. Explain other no-compatible-business states without leaving an empty selector as the only feedback.

Use current validated property, lease, organization, development-project, and district state as the source of each explanation. Avoid claiming that a property is occupied when it is merely unlisted. If an unavailable state has no specific reason in the domain model, use a clear neutral explanation such as “The owner has not listed this property for sale or lease.” Make explanations visible and accessible at desktop and narrow mobile widths.

## Acceptance and required tests

- Every property card without an available buy or lease action explains why; reasons match the underlying state.
- Cards identify known rival faction owners by public name and distinguish vacant/unlisted from occupied.
- An undeveloped development site has a clear “develop first” explanation and does not present a blank business-type control.
- A site under construction explains when it will become eligible; a completed development site offers the business types compatible with commercial property.
- Other properties with no compatible business type receive an accurate explanation; valid properties continue to show their compatible options and fit-out costs.
- Available and disabled actions retain their existing behavior; no market or engine rules change.
- Unit/UI tests cover player-owned, listed, unlisted, rival-owned, active-lease, and locked-district cases, including simultaneous sale/lease flags where valid; business UI tests cover undeveloped, under-construction, completed, and incompatible properties.
- Keyboard and screen-reader status remain clear; Playwright confirms the explanation at 320 px without horizontal overflow.
- Applicable SIM-020 and SIM-023 coverage remains intact; run `npm run validate` and applicable regressions.

## Scope boundary

No changes to property acquisition, listings, rival purchase behavior, difficulty, rent settlement, or save schema. Do not begin M18 before M17 is accepted.

## Handoff

Update `DEVELOPMENT_STATUS.md` and `CHANGELOG.md` if the UI change is user-facing; report exact validation, responsive/manual checks, limitations, and any decisions. Stop for owner acceptance before M18.

Implementation and automated validation are complete. See [DEVELOPMENT_STATUS.md](../DEVELOPMENT_STATUS.md) for changed files, exact results, and the disclosed physical-device limitation. Await owner acceptance before starting M18.
