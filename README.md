# Neon Syndicate: 1986

A single-player, browser-based business and underworld management simulator set in the fictional coastal city of San Palmera, in a permanently 1980s world. The player starts as an independent nobody, earns capital, builds contacts, acquires assets and may join, leave, found or ultimately lead organisations. Owned homes can replace rented housing; other owned properties can be rented out, maintained and resold as the market changes. The city and its rivals evolve even when the player is absent (simulated on return). All interactions occur through VICE-NET, a retro management OS; no moving characters, tactical combat, server, real authentication or multiplayer.

## Start here

1. Read [AGENTS.md](AGENTS.md), [decision register](docs/24_DECISION_REGISTER.md), [design bible](docs/01_GAME_DESIGN_BIBLE.md), [game rules](docs/02_GAME_RULES.md), [architecture](docs/16_TECHNICAL_ARCHITECTURE.md), [test strategy](docs/20_TEST_STRATEGY.md) and [implementation plan](docs/21_IMPLEMENTATION_PLAN.md).
2. Read [development status](DEVELOPMENT_STATUS.md) and the active milestone brief. M00–M20 are accepted; M21 is active.
3. For each milestone, read the linked domain specifications, implement, test, report, and stop for owner approval before the next milestone.

M00 establishes the runnable foundation; M01 adds deterministic engine systems, M02 adds local saves and clock reconciliation, and M03 adds the VICE-NET profile and dashboard interface. Use Node 24 and npm: `npm ci`, `npm run dev`, `npm run build`, `npm run preview`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test`, `npm run test:coverage`, `npm run test:integration`, `npm run test:simulation`, `npm run test:e2e`, and `npm run validate`. GitHub Pages uses Vite's relative base and deploys the validated `dist` artifact only when the manual Pages workflow is dispatched. Set the repository Pages source to **GitHub Actions**; do not publish the repository root, which contains the Vite development entrypoint.

## Suggested M00 review instruction

> Review the M00 deliverables and recorded validation results against its exit criteria. Report any remaining blockers and accept or request changes. Do not implement M01 or later until M00 is accepted.

## Documentation map

- docs/00–15: vision, mechanics, game content and UI.
- docs/16–19: architecture, models, content schemas, persistence.
- docs/20–23: testing, milestones, deployment, balancing.
- docs/24–25: decisions and deferred backlog.
- milestones/: one executable work brief per milestone M00–M21.
- content/ and tests/: placeholder guidance; M00 creates actual source and suites.

All prices and tuning values are fictional USD and provisional unless marked as confirmed. This is a local single-player game; no real-world criminal instructions or services are required.
