# 06 — City and territory

San Palmera is a fixed fictional coastal city. Create original hand-authored SVG geometry, accessible district list and adjacency graph; no external map API. Geography fixed across seeds. Proposed map layout rows west→east, north→south:

| Row    | West          | Inner west       | Inner east      | Coast       |
| ------ | ------------- | ---------------- | --------------- | ----------- |
| North  | North Heights | Airport District | Industrial Park | North Beach |
| Centre | West End      | Downtown         | Little Havana   | Ocean Drive |
| South  | Southside     | Old Town         | Port District   | Marina      |

Adjacent orthogonal cells initially linked; designer may add labelled roads/bridges. Each district has ID, geometry, adjacency, base demand per category, wealth, property price index, police activity, population proxy, faction influence and parcels. Characteristics: Southside cheap/start; West End working class; Old Town shops/restaurants; Little Havana dense retail; Industrial warehouses; Port logistics; Airport transport; Downtown premium; Ocean Drive nightlife; North Beach tourism; North Heights affluent; Marina luxury.

Initial accessible districts Southside/West End/Old Town (proposed), other districts visible but actions gated by transport/contacts/progression. Fixed major factions across world; player starts with no influence. Full target 12 districts, 150–250 named properties; first playable 20–30 properties, balance content as needed. Finite vacant parcels for future construction.

Influence: per faction and district nonnegative bounded score derived from ownership/activity, employment, reputation, relationships and objectives; normalize display to shares including independent remainder, sum 100% with stable rounding. Decays without presence. Dominance/contested thresholds configurable (example >=50% dominant and >=10 point lead; otherwise contested when two substantial shares). Hostile/unstable/developing are independent flags, not forced mutually exclusive. No territory auto-transfer when faction collapses. Map layers: influence, demand, police, owned/managed network. Use patterns/text as well as colour. Imperfect information: public holdings/news and estimates only according to intelligence level; no exact rival treasury in standard UI. M11 adds influence/development; M05 map and property navigation.
