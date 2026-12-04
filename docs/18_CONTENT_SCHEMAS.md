# 18 — Content schemas

Definitions static/versioned; runtime instances hold IDs and mutable state. Validate at build/test and load; prefer a single runtime schema source with inferred TypeScript types (library choice M00/M01). No arbitrary code from imported JSON. IDs namespaced, never repurpose IDs; migrate removed/changed content. Registry validates duplicate IDs, references, numerical ranges, enum values, prerequisites, cycles and content availability for milestone. Content versions recorded in saves; changed economics policy must be explicit (apply new tuning prospectively or pin rules if needed). Existing operations preserve contracted reward/cost/duration snapshots.

Catalogue families: districts/geometry/adjacency/parcels, properties/units, business types, resources, vehicles, jobs/operations, NPC templates/traits, roles, factions, market profiles, risk profiles, events, objectives, difficulty, balancing. Data authored as TS data or JSON validated at boundary, not imperative per-business logic. Sample (illustrative):

```json
{
  "id": "business.nightclub.standard",
  "name": "Nightclub",
  "category": "entertainment",
  "requiredPropertyTypes": ["commercial.medium", "commercial.large"],
  "establishmentCostCents": 2500000,
  "customerCapacityPerHour": 300,
  "openingHours": { "opensHour": 18, "closesHour": 4 },
  "requiredStaff": 5,
  "maximumStaff": 12,
  "requiredResources": ["beverages"],
  "demandProfileId": "demand.nightlife",
  "riskProfileId": "risk.nightlife.standard"
}
```

This example is a later business, not final capacity tuning. All fields use explicit units. Resource consumption rate/recipe, base spend, labour, upkeep, upgrade and storage profiles required in actual schema. Operation definition: requirements, duration minutes, cost/reward cents, reservations, outcomes and refund policy. Event definition: eligibility predicate union, trigger, chance basis points/weight, cooldown, choice effects, deadline/default, offline policy. Objective definition: alternative requirement groups, rewards, dependencies. Validate event effect target scope, probabilities, unsupported effect kinds and prerequisites. Seed minor names and opportunities reproducibly; fixed world geometry and major faction identities. Store original generated names as instance data. Content QA tests all definitions referenced, no unsupported feature shown. Future mod support deferred.
