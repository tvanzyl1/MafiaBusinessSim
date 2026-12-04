# 02 — Mandatory game rules

These invariants are release requirements; implement tests as their owning system enters scope. Rule IDs are stable.

| ID      | Invariant                                                         | Example verification      |
| ------- | ----------------------------------------------------------------- | ------------------------- |
| SIM-001 | Entity IDs unique, stable, never reused                           | duplicate import rejected |
| SIM-002 | Every monetary change has a ledger record                         | purchase, wages, refund   |
| SIM-003 | No unauthorised negative cash; unpaid obligations become arrears  | insufficient funds        |
| SIM-004 | Inventory nonnegative and within capacity including reservations  | simultaneous transfers    |
| SIM-005 | One legal owner per property                                      | competing purchase        |
| SIM-006 | No conflicting occupancy/leases for same space and time           | overlapping lease         |
| SIM-007 | No overlapping exclusive actor assignments                        | double booking            |
| SIM-008 | No overlapping exclusive vehicle assignments                      | maintenance vs delivery   |
| SIM-009 | Operation settlement exactly once                                 | reload at completion      |
| SIM-010 | Aggregate served demand, stock use and capacity respected         | competing clubs           |
| SIM-011 | AI subject to same funds and resource constraints                 | failed rival purchase     |
| SIM-012 | Same initial state, inputs, time and RNG produce same outcomes    | replay                    |
| SIM-013 | Rejected command is atomic, including RNG and ledger              | invalid purchase          |
| SIM-014 | Migrations preserve valid progress or safely reject               | old fixtures              |
| SIM-015 | Wall-time catch-up credited once, cap excess discarded            | repeated reload           |
| SIM-016 | Faction membership/management does not confer ownership           | resignation               |
| SIM-017 | Manager authority and spending budgets enforced                   | concurrent orders         |
| SIM-018 | Cancellation releases reserved resources with defined refunds     | cancel delivery           |
| SIM-019 | Reports reconcile to journal and valuation rules                  | period reconciliation     |
| SIM-020 | UI cannot bypass domain commands                                  | component integration     |
| SIM-021 | All persistent numeric values finite, safe and valid in units     | fuzz import               |
| SIM-022 | Deferred event consequences settle once; unrelated world advances | offline critical event    |
| SIM-023 | References resolve and lifecycle transitions are valid            | entity sale/closure       |
| SIM-024 | No stale writer may silently overwrite newer profile              | two-tab test              |
| SIM-025 | Content IDs remain stable or have explicit migration              | removed definition        |

## Tick ordering (proposed technical default)

For each due timestamp, in this order: finish operations including deliveries; trade businesses as a district batch; settle due expenses and obligations; employee/manager decisions; rival decisions; district economics/influence; eligible events; objectives. Then validate and commit checkpoint. No separate duplicate delivery processing. Only execute systems due; stable entity/command ordering within each phase. Event/operation settlement IDs are unique and idempotent. User commands reconcile eligible time first; a due tick at the same timestamp precedes command. Engine returns state plus domain events, persistence handled outside. Define stable rounding, tie-breaks and scheduler in M01/M02. No silent truncation of due work.
