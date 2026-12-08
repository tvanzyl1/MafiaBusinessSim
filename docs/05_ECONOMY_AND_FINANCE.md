# 05 — Economy and finance

Three interconnected markets: consumer demand (finite per district/category/hour), suppliers (resource quantities, prices and availability), assets (finite property, vehicles, businesses). External households/vendors may be modelled as explicit aggregate counterparties; do not pretend city money is closed if external flows exist. Rivals cannot invent funds.

## Ledger

Use safe integer cents, explicit currency USD, integer resource quantities and basis points or integer ratios for modifiers. Record immutable journal transaction ID, timestamp, cause/command, account postings, reference entities, category and counterparty. Proposed double-entry journal with balanced postings per transaction (sum zero), opening balances as entries, explicit external accounts; derive balances or validate materialised balances against postings. Personal, business and organisation accounts separate; transfers are not revenue. A player may make one-time withdrawals from active player-owned businesses to personal cash; these are transfers, not business expenses or income. Asset acquisition is capital expenditure, not instant operating expense. Inventory cost tracked at weighted average integer cents with deterministic remainder; recognise COGS when consumed/sold; no double-counting supply purchase and COGS. Cash flow, P&L and net worth (assets less liabilities, no double counting organisation interests) use documented classifications. Valuation changes are distinct from cash. Unpaid rent/payroll/maintenance become liabilities/arrears, not unapproved overdraft. Repayment settles obligation. Loans and interest M14.

## Trading

At each trading hour compute district/category demand from base, time, season, economy. Eligible open businesses weighted by attractiveness (popularity, price, condition etc). Allocate integer customers across businesses with deterministic largest remainder/tie by stable ID; cap at staff, inventory and physical capacity; redistribute remaining demand among eligible with capacity until exhausted or no capacity. Never serve more than district demand. Revenue = customers × spend; consume resources; record COGS and income. Expenses due even if closed where applicable (rent/payroll). Business condition and popularity update within bounds. Early milestones use fixed district demand and simple competitors until M10.

## Balancing

Avoid exponential growth through competition, finite parcels, variable demand, recurring costs, manager limits, maintenance and working capital. Target small business payback 10–25 profitable game days (20–50 real hours). All values provisional; use simulation reports rather than hardcoded player advantages. Separate liquidity, bank balance, asset value, inventory, liabilities and profit. No real payments.
