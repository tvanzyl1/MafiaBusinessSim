import { getFinancialReport } from "../engine";
import type { SaveEnvelope } from "../persistence/save";
import { formatMoney } from "./format";

export function FinancialsApp({ envelope }: { envelope: SaveEnvelope }) {
  const report = getFinancialReport(envelope.gameState);
  return (
    <section className="page-content" aria-labelledby="financials-heading">
      <p className="eyebrow">VICE-NET / FINANCIALS</p>
      <h1 id="financials-heading">Financial reports</h1>
      <p className="intro">
        Ledger totals for game month {report.gameMonth}. Operating results
        exclude loan principal; interest is shown separately.
      </p>
      <div className="financial-summary-grid">
        <article className="panel financial-card">
          <h2>Operating statement</h2>
          <dl>
            <div>
              <dt>Revenue</dt>
              <dd>{formatMoney(report.operatingRevenueCents)}</dd>
            </div>
            <div>
              <dt>Operating expenses</dt>
              <dd>{formatMoney(report.operatingExpenseCents)}</dd>
            </div>
            <div>
              <dt>Operating profit</dt>
              <dd>{formatMoney(report.operatingProfitCents)}</dd>
            </div>
            <div>
              <dt>Loan interest</dt>
              <dd>{formatMoney(report.interestExpenseCents)}</dd>
            </div>
          </dl>
        </article>
        <article className="panel financial-card">
          <h2>Cash flow</h2>
          <dl>
            <div>
              <dt>Ending cash</dt>
              <dd>{formatMoney(report.endingCashCents)}</dd>
            </div>
            <div>
              <dt>Change this game month</dt>
              <dd>{formatMoney(report.cashFlowCents)}</dd>
            </div>
            <div>
              <dt>Asset book value</dt>
              <dd>{formatMoney(report.assetValueCents)}</dd>
            </div>
          </dl>
        </article>
        <article className="panel financial-card">
          <h2>Debt and net worth</h2>
          <dl>
            <div>
              <dt>Loan principal</dt>
              <dd>{formatMoney(report.loanPrincipalCents)}</dd>
            </div>
            <div>
              <dt>Loan arrears</dt>
              <dd>{formatMoney(report.loanArrearsCents)}</dd>
            </div>
            <div>
              <dt>Other arrears</dt>
              <dd>{formatMoney(report.otherArrearsCents)}</dd>
            </div>
            <div>
              <dt>Estimated net worth</dt>
              <dd>{formatMoney(report.estimatedNetWorthCents)}</dd>
            </div>
          </dl>
        </article>
      </div>
      <p className="muted financial-note">
        Net worth uses recorded asset book values and visible cash less loan
        balances and arrears. It does not estimate organisation assets or market
        sale prices.
      </p>
    </section>
  );
}
