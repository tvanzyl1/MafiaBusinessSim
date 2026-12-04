# 16 — Technical architecture

Recommended stack: strict TypeScript, React, Vite, Zustand, CSS custom properties, SVG, npm, Vitest, React Testing Library, fast-check, Playwright, ESLint, Prettier, GitHub Actions. Select compatible maintained versions in M00, pin lockfile and Node version, document decisions. No server, external AI, runtime database, real authentication or service worker. Static project-site deployment with relative base and hash/in-app navigation, no server rewrite required.

## Layers

- `src/engine/`: pure domain rules, scheduler, RNG, commands, economy, market, operations, AI, events. No DOM, React, localStorage, Date.now, network or Math.random. Accept inputs including virtual time/seed. Returns result or typed rejection; state unchanged on rejection. Stable ordering, no mutation of caller-owned state. Implement immutable drafts or equivalent transactional state.
- `src/models/`: shared serialisable types and domain value definitions; no infrastructure dependencies.
- `src/content/`: validated declarative catalogues and registry; engine receives registry explicitly.
- `src/application/`: command orchestration, wall-clock reconciliation, validation, profile switching and save coordination, projection/selectors. Inject storage/time/id adapters. Serialize command dispatch and timer reconciliation.
- `src/persistence/`: envelope codec, storage adapter, migration chain, import/export, writer lease/lock and recovery. No domain calculations.
- `src/store/`: Zustand read projections, UI state and command dispatch; domain state has one authoritative owner. Do not persist duplicate copies via generic middleware.
- `src/ui/`: React screens, accessible components, CSS styles and assets. UI reads projections, issues commands; no direct mutation or hidden rival data in normal UI.
- `tests/{unit,integration,simulation,regression,persistence,e2e,fixtures}/`; `.github/workflows/` CI and deploy. Split files by domain as needed, avoid empty scaffolding beyond active scope.

## Contracts

`execute(state, command, context): Result<{state, events}, DomainError>` and `advance(state, targetMinute, context)` illustrative APIs. Context contains immutable catalogue and explicit deterministic inputs. Domain command contains actor, unique request ID where idempotency matters, expected state revision when needed; application obtains wall time separately. Validate authority, references, resources, time and rules before effects. New ID allocation from persisted counters or injected deterministic source; never use wall time as domain ID. PRNG state and algorithm version persisted; stable iteration/sort (avoid locale-dependent ordering). Rejected commands consume no RNG. JSON plain serialisable data; no Map/Set/class instances in persisted state, no undefined/NaN/infinite values. Money safe integer cents, timestamps integer game minutes, wall milliseconds separate.

## Performance and maintainability

Batch due work chronologically; no render every simulated minute, avoid quadratic scans on large histories, use derived indexes not duplicated authority. Cap routine notification history and archive journal with reconciled opening balances only after verified accounting tests; preserve necessary transaction/settlement IDs until no replay possible. Bound entity counts, event chains, retries and catch-up work. Profile and benchmark rather than adding workers prematurely. If worker introduced later, maintain same engine contract and atomic commits. Version schema/content separately from build. Document decisions and tests. See 17–22.
