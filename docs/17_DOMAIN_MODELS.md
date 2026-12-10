# 17 — Domain models and relationships

Conceptual contract; implement fields incrementally by milestone, not speculative unused systems. IDs opaque strings, stable. Discriminated unions for states and typed commands. References checked at load and commit. OwnerRef = person | organisation | external entity (explicit ID); management authority separate. Currency cents, resource units, game minute timestamps, basis-point modifiers.

| Entity         | Key fields / relations                                                                                                                  |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| GameState      | schema/content rules version, revision, clock, rng, next IDs, playerId, entity collections, scheduler, ledger, campaign, pending events |
| Player/person  | id, name, attributes, personal accounts, residence, affiliation, reputation, heat, active operation                                     |
| Organisation   | id, name, type, leadership, accounts, members, policy, strategy, reputation, status                                                     |
| Membership     | personId, orgId, rank, joined/left minute, permissions, status                                                                          |
| Contact        | personId, relationship, known services, unlocks, last interaction                                                                       |
| District       | static definition ID, dynamic demand/price/heat, influence scores                                                                       |
| Parcel         | fixed definition ID, districtId, development availability                                                                               |
| Property/unit  | ownerRef, parcelId, unitIds, type, condition, valuation, listing                                                                        |
| Lease          | unitId, tenantRef, ownerRef or derived landlord, start/end, rent, deposit, arrears, status                                              |
| Business       | stable businessId, player-facing trading name, ownerRef, unitId, definitionId, status, stock locations, staffing, manager, pricing, popularity, condition |
| Vehicle        | ownerRef, definitionId, capacity, condition, reservations, location                                                                     |
| Employee       | personId, employerRef, role, salary, competence, morale, loyalty, ambition, reliability                                                 |
| Inventory      | locationId, resourceId, onHand, reserved, cost basis; inbound space reservation                                                         |
| Operation      | actorRef, ownerRef, vehicleId?, definitionId, due/start, state, reservation IDs, settlementId                                           |
| Reservation    | kind, entity/resource ID, quantity/time window, operationId, status                                                                     |
| Ledger/account | accountId, ownerRef, class; journal ID, cause, timestamp, balanced postings, tags                                                       |
| Obligation     | debtor/creditor, type, amount due, due time, paid amount, status                                                                        |
| Event          | definitionId, target refs, severity, status, deadline, choice, settlementId                                                             |
| Investigation  | targetRef, severity, status, progress, case events                                                                                      |
| Relationship   | pair of organisation/person IDs, type, bounded score                                                                                    |
| Objective      | definitionId, progress, completion time, reward settlement                                                                              |
| Scheduler      | due tasks keyed by timestamp, phase, stable ID; reconstructable from durable state if proven equivalent                                 |

Use explicit lifecycle transitions; terminal operations/events cannot be reopened. Soft retire/archive entities where references needed. Validate unique owners, occupancy, funds, permissions, reservations, cross references and scheduler consistency. Deleting a profile is storage operation, never domain command. View models show only known information; app projections can expose estimated rival data but not exact hidden fields. Save envelope separate from state (19).
