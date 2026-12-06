# M18 — Difficulty-gated leases from rival factions

Status: implementation complete; awaiting owner acceptance on 2026-12-06. M17 was accepted on 2026-12-06.

## Read first

[AGENTS.md](../AGENTS.md), [status](../DEVELOPMENT_STATUS.md), [decision register](../docs/24_DECISION_REGISTER.md), [rules](../docs/02_GAME_RULES.md), [05_ECONOMY_AND_FINANCE](../docs/05_ECONOMY_AND_FINANCE.md), [07_PROPERTY_AND_BUSINESSES](../docs/07_PROPERTY_AND_BUSINESSES.md), [10_ORGANISATIONS_AND_FACTIONS](../docs/10_ORGANISATIONS_AND_FACTIONS.md), [11_RIVAL_AI](../docs/11_RIVAL_AI.md), [16_TECHNICAL_ARCHITECTURE](../docs/16_TECHNICAL_ARCHITECTURE.md), [17_DOMAIN_MODELS](../docs/17_DOMAIN_MODELS.md), [19_SAVE_SYSTEM](../docs/19_SAVE_SYSTEM.md), and [20_TEST_STRATEGY](../docs/20_TEST_STRATEGY.md).

## Implement

On Casual and Standard only, allow the player to lease an eligible, vacant premise owned by a rival faction. Keep faction ownership unchanged. Ruthless and Hardcore must continue to block this route even when a direct command is submitted; enforce the rule in the domain engine as well as in the UI. Existing district access, property/business compatibility, funds, lease term, deposit, rent, occupancy, and cancellation rules remain in force.

Treat a premises as unavailable if it has an active lease, active business occupancy, active construction, or another reservation that prevents tenancy. Keep rival sale eligibility separate from player lease eligibility: a rival-owned premise offered for lease must not become available for player purchase, and its landlord must remain the recorded legal owner.

Settle tenant rent, arrears and payments exactly once. Preserve player rent expense and arrears reporting while crediting collected amounts to the owning faction's treasury through balanced ledger entries. On lease expiry, refund or offset the deposit under current rules and restore lease availability for a still-eligible vacant rival-owned premise without enabling sale. Handle owner state consistently if the faction collapses or changes status; document and test that lifecycle before declaring acceptance.

Prefer deriving eligibility from validated ownership, vacancy, district, and difficulty state unless implementation review shows persisted listing state is necessary. Assess save compatibility and schema migration before coding; no migration is pre-approved.

M18 lifecycle implementation for owner review: an active lease remains valid through its original term if the owner faction becomes dissolved. Rent, arrears payments, and any deposit offset continue to credit the faction's retained treasury account; any refundable deposit remainder still returns to the tenant. The faction keeps the property, no new lease is allowed, and expiry does not relist the property. This behavior adds no persisted fields or migration.

## Acceptance and required tests

- Casual and Standard can lease eligible vacant rival-owned premises; Ruthless and Hardcore reject the command atomically with a clear reason.
- UI availability matches engine authorization; forged/direct commands cannot bypass the difficulty gate.
- Occupied, leased, under-construction, reserved, locked-district, insufficient-cash, and incompatible-property cases are rejected without partial mutation or ledger changes.
- Deposit, daily rent, arrears, arrears payment, landlord treasury credit, lease expiry, deposit settlement, listing restoration, and exact-once behavior reconcile in the ledger.
- Rival ownership and sale availability remain intact; expired rival leases never list the rival property for player purchase.
- Save/load and old-save compatibility are verified; add a migration only if the chosen data changes require it.
- Add traceability for SIM-002, SIM-003, SIM-005, SIM-006, SIM-009, SIM-020, SIM-021, and SIM-023. Run relevant regression suites and `npm run validate`.

## Scope boundary

No rival property purchase rebalance, forced reservation of a starter property, lease access on Ruthless/Hardcore, player purchase of rival-owned premises, bargaining, or new property content. Do not change provisional prices or lease durations without a separately recorded decision.

## Handoff

Update `DEVELOPMENT_STATUS.md`, `CHANGELOG.md`, test traceability, and the decision register if implementation reveals an approved-scope detail that needs a new decision. Report validation, ledger/accounting evidence, save compatibility, difficulty matrix, manual responsive checks, and limitations. Stop for owner acceptance.

Implementation and full automated validation are complete. See [DEVELOPMENT_STATUS.md](../DEVELOPMENT_STATUS.md) for exact test results, accounting and owner-lifecycle behavior, save compatibility, responsive verification, and disclosed bundle/device limitations. Await owner acceptance before M19.
