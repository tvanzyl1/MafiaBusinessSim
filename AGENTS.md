# AGENTS.md — repository instructions

## Mission and authority

Build Neon Syndicate: 1986 incrementally. The owner approves milestone progression and changes to confirmed design. Read README.md, DEVELOPMENT_STATUS.md, docs/24_DECISION_REGISTER.md, docs/01_GAME_DESIGN_BIBLE.md, docs/02_GAME_RULES.md, docs/16_TECHNICAL_ARCHITECTURE.md, docs/20_TEST_STRATEGY.md and the active milestone's linked documents before changing code. Check existing git status and preserve unrelated work.

Precedence: explicit current owner instruction > confirmed entries in decision register > mandatory game rules and architecture > domain specs > milestone scope > illustrative examples. A milestone limits scope; it does not override invariants. Proposed defaults may be implemented as configurable initial values within authorised scope, but must not be promoted to confirmed without approval. If a material conflict remains, report it and do not silently choose a contradictory design. Minor implementation choices may be made and logged.

## Engineering constraints

- TypeScript strict, React, Vite, CSS custom properties, Zustand as UI/application store; pure deterministic engine independent of browser/React/storage. No backend, external AI, credentials, paid APIs or runtime network dependency except same-origin optional update check. npm and committed lockfile. Static relative-path deployment for GitHub Pages.
- All domain mutations use validated commands or engine ticks. Failed commands are atomic; stable IDs, ordered processing, seeded versioned RNG, injectable clock/ID generation. No Math.random or wall-clock reads inside domain logic. Money is safe integer cents; quantities and times have explicit units. Validate bounds and overflow.
- Keep content declarative, validated and versioned. No executable content or eval. Prefer composable modules, not one giant file. Avoid premature generic frameworks; implement only what the milestone requires.
- Save after committed mutations and bounded clock checkpoints; versioned envelopes, safe import, migrations, backup/recovery, writer coordination. Never silently reset a save or claim browser persistence is guaranteed. No actual login/password. Do not collect telemetry without owner approval.
- Mobile-first usable retro OS; accessible controls, keyboard navigation, contrast, reduced motion, no essential hover, no forced CRT effects. All risk/conflict mechanisms fictional and abstract.
- Vite hashed assets, app/build/schema versions, update check and save-before-reload. No service worker initially. Do not deploy publicly without owner approval.

## Workflow

1. Confirm active milestone and its exit criteria; inspect existing implementation and tests.
2. Add/adjust tests with the feature; keep deterministic seeds and clocks. Preserve old tests/fixtures. Never weaken assertions, skip failing tests or fabricate results to pass a gate.
3. Implement the smallest coherent vertical slice, then run relevant unit, integration, property, UI and e2e tests plus full validation at milestone exit. Include negative and boundary cases. Test failure paths and migration compatibility where relevant.
4. Review diff, data migrations, resource reservations, ledger and UI responsiveness. Do not commit secrets, generated build output or dependency directories. Do not push, publish, or commit unless authorised.
5. Update DEVELOPMENT_STATUS.md with actual commands, results, manual checks, known issues, open decisions and exact next milestone; update CHANGELOG.md for user-facing changes; add decision entries for any material new assumption. Do not report unrun checks as passed.
6. Stop after the milestone and report deliverables, tests, coverage where applicable, manual verification, blockers and next steps. Owner must approve progression. An implementation complete but unverified milestone is not accepted.

## Test expectations

Use Vitest, React Testing Library, fast-check and Playwright; virtual time rather than sleep; reproducible seeds; headless long-run simulations; coverage as supporting evidence only. See docs/20_TEST_STRATEGY.md. CI must block deploy on required failures. Never test against real user saves or production data.
