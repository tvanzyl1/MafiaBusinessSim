# 23 — Balancing guidelines (provisional)

Store all tuning in validated configuration. Do not treat illustrative charts or prior conversation examples as measured results. Fictional USD; engine integer cents. Default rate 5 real minutes/game hour; 2 real hours/game day. First job ~75 sec, vehicle ~30–60 active minutes, leased business ~1–3 hours, hire ~3–6 hours, permanent business ~6–12 hours; test and adjust. Small business payback 10–25 profitable game days; preserve viable low-risk and high-risk abstract routes. Avoid repeat-click income, excessive waiting and overnight ruin in Standard. Income may be negative offline.

| Parameter                  |   Casual | Standard | Ruthless |     Hardcore |
| -------------------------- | -------: | -------: | -------: | -----------: |
| Starting cash USD          |      500 |      250 |      150 |          100 |
| Offline cap real hours     |       24 |       12 |       24 |           48 |
| Expense pressure           |      low |   normal |     high |         high |
| Rival/enforcement pressure |      low |   normal |     high |    very high |
| Employee turnover          |      low |   normal |     high |         high |
| Critical offline decision  | deferred | deferred | deadline | auto/default |
| Permanent character loss   |       no |       no |       no |     possible |

These caps intentionally reflect earlier proposals (harder modes simulate longer, increasing exposure as well as possible income); not yet balance-tested. M08 implement difficulty effects only where systems exist, explicit UI. Suggested starter modifiers Casual income 1.10, expenses 0.85, risk 0.70; Standard 1.0; Ruthless expenses 1.15, risk 1.25; Hardcore expenses 1.25, risk 1.50. Provisional; clamp probability and keep RNG deterministic. Use separate knobs for AI and player where justified; never silently exempt AI from resource rules. Non-hardcore recovery guaranteed path to basic jobs, arrears not negative cash. Difficulty changes prospectively, reconcile previous mode first; Hardcore locked. No hunger or energy.

Run test strategies and compare median/p10/p90 outcomes, time to milestones, failure rates, demand saturation, inflation, faction survival, player decision frequency and save size. Track tuning version and before/after data. Balance through natural constraints (limited demand, stock, labour, parcels, costs, authority). Set explicit limits on growth of state, not arbitrary wealth cap except safe integer overflow protection. Changes to time scale or contracted obligations require save compatibility decision. See 03/07/08 for starter values; do not duplicate in source.
