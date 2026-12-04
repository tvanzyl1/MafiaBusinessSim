# M03 — Retro operating system and profiles

Status: implemented and validated 2026-12-04; awaiting owner acceptance. Prerequisite: M02 accepted by owner.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), and [01_GAME_DESIGN_BIBLE](../docs/01_GAME_DESIGN_BIBLE.md), [04_TIME_AND_OFFLINE_SIMULATION](../docs/04_TIME_AND_OFFLINE_SIMULATION.md), [15_UI_AND_VISUAL_IDENTITY](../docs/15_UI_AND_VISUAL_IDENTITY.md), [19_SAVE_SYSTEM](../docs/19_SAVE_SYSTEM.md), [22_DEPLOYMENT_AND_VERSIONING](../docs/22_DEPLOYMENT_AND_VERSIONING.md).

## Implement

Implement local profile create/select/delete (confirm), difficulty selection, dashboard, navigation, settings, save/import/export UI, offline summary and version/update notice. Accessible responsive layouts, loading/error and read-only writer state. Show only implemented functionality; placeholders clearly locked.

## Acceptance and required tests

E2E create→reload→select, export/import, invalid import, save error, update save-before-reload; 320/390/768/1440 widths; keyboard navigation, no real login, no fake game capabilities.

In addition: add traceability to applicable SIM invariants, test positive/negative/boundary cases, run all applicable prior regression suites and `npm run validate`; report actual results. Perform relevant manual desktop/mobile smoke (or disclose unavailable). Review save compatibility, deterministic behavior, accessibility and no scope drift. A check not run is not passed.

## Scope boundary

Do not build business, property or crew screens beyond clearly locked navigation.

## Handoff

Update DEVELOPMENT_STATUS.md and CHANGELOG.md, record material decisions and any unverified items. Report files changed, commands/results, acceptance checklist, known defects and next action. Owner acceptance is pending; do not start M04 until accepted.
