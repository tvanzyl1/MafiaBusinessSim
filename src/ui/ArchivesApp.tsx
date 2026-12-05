import type { SaveEnvelope } from "../persistence/save";

export function ArchivesApp({ envelope }: { envelope: SaveEnvelope }) {
  const archive = envelope.gameState.journalArchive;
  const months = [...archive.months].sort(
    (left, right) => right.monthIndex - left.monthIndex,
  );
  return (
    <section className="page-content" aria-labelledby="archives-heading">
      <p className="eyebrow">VICE-NET / ARCHIVES</p>
      <h1 id="archives-heading">Historical ledger archive</h1>
      <p className="intro">
        Monthly summaries retain past financial activity. Detailed ledger
        entries remain available for the most recent 30 game days.
      </p>
      <div className="financial-summary" aria-label="Archive retention">
        <article className="panel">
          <h2>Archived transactions</h2>
          <strong>{archive.archivedTransactionCount.toLocaleString()}</strong>
        </article>
        <article className="panel">
          <h2>Detailed transactions retained</h2>
          <strong>{envelope.gameState.journal.length.toLocaleString()}</strong>
        </article>
      </div>
      {months.length === 0 ? (
        <p className="panel muted">
          Monthly summaries appear after your first game month.
        </p>
      ) : (
        <div className="table-scroll">
          <table>
            <caption>Archived ledger totals by game month</caption>
            <thead>
              <tr>
                <th scope="col">Game month</th>
                <th scope="col">Transactions</th>
                <th scope="col">Cash account change</th>
                <th scope="col">Most common entry</th>
              </tr>
            </thead>
            <tbody>
              {months.map((month) => {
                const commonCause = Object.entries(
                  month.transactionCountsByCause,
                ).sort((left, right) => right[1]! - left[1]!)[0];
                return (
                  <tr key={month.monthIndex}>
                    <th scope="row">{month.monthIndex + 1}</th>
                    <td>{month.transactionCount.toLocaleString()}</td>
                    <td>
                      {formatCents(
                        month.postingTotals["account.player.cash"] ?? 0,
                      )}
                    </td>
                    <td>{commonCause?.[0]?.replaceAll("_", " ") ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function formatCents(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}
