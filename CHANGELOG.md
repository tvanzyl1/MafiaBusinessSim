# Changelog

## Unreleased — M00 foundation

- Added a strict TypeScript React/Vite project with Zustand, version metadata, relative hashed production assets and a small accessible VICE-NET shell.
- Added pinned Node/npm tooling, Vitest and Playwright smoke suites, lint/format/typecheck scripts, CI validation, and a Pages artifact workflow that does not deploy.
- Added build checks for project-subpath paths, hashed assets and version metadata, plus a same-origin SVG favicon. No game simulation or persistence is implemented.

## Unreleased — M01 simulation foundation

- Added deterministic versioned RNG, safe-cents accounts and balanced journal, validated transfers, scheduled credits, stable virtual-time ordering, and state validation.
- Added replay, atomic-rejection, seeded property and bounded simulation tests. Persistence and game content remain out of scope.

## Unreleased — M02 clock and persistence foundation

- Added capped offline clock reconciliation, fractional carry, rollback handling, versioned local profile saves, migrations, backup/recovery, import/export preparation, and exclusive writer coordination.
- Added clock and persistence tests. No profile UI or business operations are included.

## Unreleased — M03 VICE-NET and profiles

- Added local profile creation, selection and confirmed deletion; a responsive VICE-NET dashboard, navigation and settings; and fresh-slot save import/export with preview.
- Added offline return summaries, same-origin update notices with save-before-reload, periodic clock checkpoints, and clear storage error/read-only states. Future game apps remain locked until implemented.
- Added UI/E2E coverage for profiles, saves, update flow, storage failures, deletion confirmation, keyboard access and required viewport widths.

## Unreleased — M04 personal economy

- Added difficulty-based starting cash, seeded rotating job offers and contact names, timed personal work with exactly-once journal settlement, transport purchases, housing choices, daily expenses and recoverable arrears.
- Added dashboard onboarding goals and Classifieds, Contacts, Garage and Banking apps. Existing M03 saves migrate to schema 2 while preserving their cash balance.
- Added deterministic engine, migration, UI and E2E coverage for work, expenses, transport and responsive navigation.

## Unreleased — M05 city and property market

- Added the fixed 12-district San Palmera map, 24 named properties, three initially accessible districts, and map/list navigation.
- Added validated property purchase and sale, tenant-preserving ownership transfer, leases, daily rent income and obligations, arrears recovery, refundable deposits and lease expiry.
- Migrates M04 schema 2 saves to schema 3 while preserving the existing personal economy; added responsive and keyboard-accessible property UI with engine, migration, UI and E2E coverage.

## Documentation baseline

- Initial project starter covering the agreed vision, technical design, provisional balancing and M00–M16 work briefs.
