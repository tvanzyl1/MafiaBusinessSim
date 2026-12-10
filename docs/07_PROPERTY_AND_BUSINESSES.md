# 07 — Properties and businesses

Parcel (fixed geographic ID) → property/building → occupancy unit → lease or owner occupancy → business. Proposed MVP one unit per building; later multi-unit via explicit unit IDs. Property has one owner; business has separate owner/operator; managerial permission is separate. Buying occupied property preserves valid lease; sale cannot silently evict or transfer tenant business. Lease has parties, unit, start/end, rent, deposit, status; prohibit overlapping occupancy. Property can be vacant, listed, leased, occupied, under construction, redeveloped. Purchase/lease/listing require availability, funds, authority and zoning. Auctions optional later; concurrent bids settle with stable tie-breaks. Construction only on predefined parcels, funds/time reserved, completion creates finite units. Redevelopment cannot orphan existing occupants; explicit resolution required.

Business lifecycle: acquire/establish → fit out → operate → upgrade → automate → sell/close. A business has a player-editable trading name separate from its stable ID and catalogue type; a new name defaults to the business type and property name, and existing saves receive that same deterministic default. Business owns stock/equipment, staff assignments, opening hours, pricing, condition, capacity, reputation, security (abstract), heat and manager reference. Revenue needs available stock, staffing, customer demand and open state. Cross-midnight hours (18→04) supported. No staff/inventory may reduce or halt trade. Business and building valuations distinct. Selling transfers only specified assets, cancels or resolves outstanding obligations/reservations, preserves audit history.

| Initial business type | Fit-out USD (proposed, excludes property) | Resource            | Main purpose            |
| --------------------- | ----------------------------------------: | ------------------- | ----------------------- |
| Trading stall         |                                       500 | general merchandise | first recurring revenue |
| Laundromat            |                                     1,500 | supplies            | predictable service     |
| Pawn shop             |                                     3,500 | second-hand goods   | resale                  |
| Garage                |                                     2,500 | vehicle parts       | service/repair (later)  |
| Bar                   |                                     7,500 | beverages           | hospitality             |
| Nightclub             |                                    25,000 | beverages           | high demand/influence   |
| Warehouse             |                                    10,000 | none                | storage/logistics       |

M06 implements first three; other types M14 or explicit milestone additions. Earlier conversation purchase examples ($8k laundromat, $15k pawn, $120k nightclub) were illustrative whole-asset pricing, not binding fit-out costs. Other future types: restaurant, hotel, casino, shipping company, repair workshop. Example retail premise $8,500 or $95/day; warehouse $42,000 or $380/day. Lease startup lowers barrier. All tuning in content. Upgrade capacity, equipment, maintenance, security, marketing, staffing. Test sale, closure, lease expiration, arrears, midnight, supply shortage, ownership and accounting.
