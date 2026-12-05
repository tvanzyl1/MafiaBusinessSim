import { EVENT_DEFINITIONS } from "../content/events";
import type { EventCommand } from "../engine";
import type { SaveEnvelope } from "../persistence/save";

type EventAction = EventCommand extends infer Command
  ? Command extends { requestId: string }
    ? Omit<Command, "requestId">
    : never
  : never;

export function EventInbox({
  envelope,
  loading,
  onCommand,
}: {
  envelope: SaveEnvelope;
  loading: boolean;
  onCommand: (command: EventAction) => void;
}) {
  const { eventSystem, clockMinute } = envelope.gameState;
  const pending = eventSystem.events.filter(
    (event) => event.status === "pending",
  );
  const news = [...eventSystem.news].reverse();
  return (
    <section className="page-content" aria-labelledby="messages-heading">
      <p className="eyebrow">VICE-NET / MESSAGES</p>
      <h1 id="messages-heading">Decision inbox</h1>
      <p className="intro">
        Incoming requests and local reports are recorded here. Decisions are
        final once submitted.
      </p>
      <div className="job-list">
        {pending.length === 0 ? (
          <article className="panel job-card">
            <h2>No decisions waiting</h2>
            <p>New reports arrive as the city clock advances.</p>
          </article>
        ) : (
          pending.map((event) => {
            const definition = EVENT_DEFINITIONS.find(
              (entry) => entry.id === event.definitionId,
            );
            if (!definition) return null;
            const minutes =
              event.dueMinute === null
                ? null
                : Math.max(0, event.dueMinute - clockMinute);
            return (
              <article className="panel job-card" key={event.eventId}>
                <p className="eyebrow">
                  {event.deferredOffline
                    ? "AWAITING YOUR DECISION"
                    : event.dueMinute === null
                      ? "NO DEADLINE"
                      : `${minutes} MINUTES REMAIN`}
                </p>
                <h2>{definition.headline}</h2>
                <p>{definition.body}</p>
                <div className="event-choices">
                  {definition.choices.map((choice) => (
                    <button
                      key={choice.id}
                      type="button"
                      disabled={loading}
                      onClick={() =>
                        onCommand({
                          type: "resolveEvent",
                          eventId: event.eventId,
                          choiceId: choice.id,
                        })
                      }
                    >
                      {choice.label}
                    </button>
                  ))}
                </div>
              </article>
            );
          })
        )}
      </div>
      <h2>City news</h2>
      <div className="job-list">
        {news.length === 0 ? (
          <p className="muted">No reports have been filed yet.</p>
        ) : (
          news.map((entry) => (
            <article className="panel job-card" key={entry.newsId}>
              <p className="eyebrow">
                DAY {Math.floor(entry.minute / 1_440) + 1}
              </p>
              <h3>{entry.headline}</h3>
              <p>{entry.body}</p>
            </article>
          ))
        )}
      </div>
    </section>
  );
}

export function Intelligence({ envelope }: { envelope: SaveEnvelope }) {
  const { eventSystem, businessState, clockMinute } = envelope.gameState;
  const activeCases = eventSystem.investigations.filter(
    (item) => item.status === "active",
  );
  const activeClosures = eventSystem.closures.filter(
    (item) => item.status === "active",
  );
  return (
    <section className="page-content" aria-labelledby="intelligence-heading">
      <p className="eyebrow">VICE-NET / INTELLIGENCE</p>
      <h1 id="intelligence-heading">Pressure and attention</h1>
      <p className="intro">
        Heat is an abstract measure of attention. It decays over time; it does
        not describe tactical police activity.
      </p>
      <div className="stats-grid">
        <article className="stat-card">
          <p>Personal heat</p>
          <strong>{eventSystem.playerHeat} / 100</strong>
          <small>Daily recovery applies automatically</small>
        </article>
        <article className="stat-card">
          <p>Open investigations</p>
          <strong>{activeCases.length}</strong>
          <small>Review response options in Legal</small>
        </article>
        <article className="stat-card">
          <p>Temporary closures</p>
          <strong>{activeClosures.length}</strong>
          <small>Other city activity continues</small>
        </article>
      </div>
      <h2>Business attention</h2>
      <div className="job-list">
        {businessState.businesses
          .filter((business) => business.status === "active")
          .map((business) => (
            <article className="panel job-card" key={business.businessId}>
              <h3>{business.definitionId}</h3>
              <p>
                Heat: {eventSystem.businessHeat[business.businessId] ?? 0} / 100
              </p>
              <p>
                {business.isOpen ? "Open" : "Closed"}
                {activeClosures.some(
                  (closure) => closure.businessId === business.businessId,
                )
                  ? " · temporary review"
                  : ""}
              </p>
            </article>
          ))}
        {businessState.businesses.every(
          (business) => business.status !== "active",
        ) && <p className="muted">No active businesses.</p>}
      </div>
      <h2>District attention</h2>
      <div className="job-list">
        {Object.entries(eventSystem.districtHeat).map(([districtId, heat]) => (
          <article className="panel job-card" key={districtId}>
            <h3>{districtId}</h3>
            <p>Heat: {heat} / 100</p>
          </article>
        ))}
      </div>
      <p className="muted">
        Current day: {Math.floor(clockMinute / 1_440) + 1}
      </p>
    </section>
  );
}

export function Legal({
  envelope,
  loading,
  onCommand,
}: {
  envelope: SaveEnvelope;
  loading: boolean;
  onCommand: (command: EventAction) => void;
}) {
  const { eventSystem, accounts } = envelope.gameState;
  const cases = eventSystem.investigations.filter(
    (item) => item.status === "active",
  );
  const cash = accounts["account.player.cash"]?.balanceCents ?? 0;
  return (
    <section className="page-content" aria-labelledby="legal-heading">
      <p className="eyebrow">VICE-NET / LEGAL</p>
      <h1 id="legal-heading">Legal desk</h1>
      <p className="intro">
        Choose a fictional, abstract response for each open inquiry. Counsel
        costs $5 per severity point.
      </p>
      <div className="job-list">
        {cases.length === 0 ? (
          <article className="panel job-card">
            <h2>No active cases</h2>
            <p>New inquiries will appear here.</p>
          </article>
        ) : (
          cases.map((record) => (
            <article className="panel job-card" key={record.caseId}>
              <p className="eyebrow">
                SEVERITY {record.severity} · OPENED DAY{" "}
                {Math.floor(record.openedMinute / 1_440) + 1}
              </p>
              <h2>{record.caseId}</h2>
              <p>
                Target: {record.targetType} · {record.targetId}
              </p>
              <div className="event-choices">
                <button
                  type="button"
                  disabled={loading || cash < 500 * record.severity}
                  onClick={() =>
                    onCommand({
                      type: "resolveInvestigation",
                      caseId: record.caseId,
                      choice: "counsel",
                    })
                  }
                >
                  Seek counsel · {formatMoney(500 * record.severity)}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    onCommand({
                      type: "resolveInvestigation",
                      caseId: record.caseId,
                      choice: "cooperate",
                    })
                  }
                >
                  Cooperate
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    onCommand({
                      type: "resolveInvestigation",
                      caseId: record.caseId,
                      choice: "contest",
                    })
                  }
                >
                  Contest
                </button>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}

function formatMoney(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
