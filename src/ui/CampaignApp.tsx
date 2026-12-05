import { getCampaignDashboardData, getCityRankings } from "../engine";
import type { SaveEnvelope } from "../persistence/save";

export function CampaignApp({ envelope }: { envelope: SaveEnvelope }) {
  const state = envelope.gameState;
  const campaign = getCampaignDashboardData(state);
  const completedCount = campaign.chapters.filter(
    (chapter) => chapter.completion,
  ).length;
  return (
    <section className="page-content" aria-labelledby="campaign-heading">
      <p className="eyebrow">VICE-NET / CAMPAIGN</p>
      <h1 id="campaign-heading">Campaign and long-term goals</h1>
      <p className="intro">
        Choose your own way through San Palmera. Campaign goals guide progress;
        they do not gate capabilities or close the sandbox.
      </p>
      <div className="campaign-summary" aria-label="Campaign progress">
        <strong>
          {completedCount} of {campaign.chapters.length} chapters complete
        </strong>
        <span>
          {campaign.sandboxOpen
            ? "Campaign complete · the city remains open"
            : "Sandbox play continues throughout the campaign"}
        </span>
      </div>
      <section aria-labelledby="campaign-capabilities-heading">
        <h2 id="campaign-capabilities-heading">Capabilities at hand</h2>
        <div className="campaign-capabilities">
          {campaign.capabilities.map((capability) => (
            <article className="panel campaign-capability" key={capability.id}>
              <div className="campaign-chapter-heading">
                <h3>{capability.title}</h3>
                <span className="status-chip">
                  {capability.available ? "Available" : "Not available"}
                </span>
              </div>
              <p>{capability.detail}</p>
            </article>
          ))}
        </div>
      </section>
      <section aria-labelledby="chapters-heading">
        <h2 id="chapters-heading">Chapters I–IX</h2>
        <div className="campaign-chapters">
          {campaign.chapters.map((chapter) => (
            <article className="panel campaign-chapter" key={chapter.id}>
              <div className="campaign-chapter-heading">
                <h3>
                  {toRoman(chapter.chapter)} · {chapter.title}
                </h3>
                <span className="status-chip">
                  {chapter.completion
                    ? `Complete · Day ${dayNumber(chapter.completion.completedMinute)}`
                    : chapter.available
                      ? "Available"
                      : "Guidance locked"}
                </span>
              </div>
              <p>{chapter.summary}</p>
              <ul className="campaign-paths">
                {chapter.paths.map((path) => (
                  <li key={path.id}>
                    <strong>{path.label}</strong>
                    <span>
                      {path.complete
                        ? "Requirements met"
                        : `${path.requirementsMet}/${path.requirementCount} requirements`}
                    </span>
                  </li>
                ))}
              </ul>
              {chapter.completion && (
                <p className="muted">
                  Route recorded:{" "}
                  {chapter.paths.find(
                    (path) => path.id === chapter.completion?.pathId,
                  )?.label ?? chapter.completion.pathId}
                  {" · "}one-time reward $
                  {formatMoney(chapter.completion.rewardCents)}
                </p>
              )}
            </article>
          ))}
        </div>
      </section>
      <section aria-labelledby="contact-arcs-heading">
        <h2 id="contact-arcs-heading">Contact arcs</h2>
        <div className="campaign-arcs">
          {campaign.contactArcs.map((arc) => (
            <article className="panel campaign-arc" key={arc.id}>
              <h3>{arc.title}</h3>
              <p>
                {arc.contactKnown
                  ? `${arc.completedSteps} of ${arc.stepCount} steps complete`
                  : "Meet this contact to begin"}
              </p>
              <ol>
                {arc.steps.map((step) => (
                  <li key={step.id}>
                    <span
                      aria-label={step.complete ? "Complete" : "Not complete"}
                    >
                      {step.complete ? "✓" : "○"}
                    </span>{" "}
                    {step.title}
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>
      </section>
      <section aria-labelledby="achievements-heading">
        <h2 id="achievements-heading">Achievements</h2>
        <div className="campaign-achievements">
          {campaign.achievements.map((achievement) => (
            <article
              className={`panel campaign-achievement ${achievement.unlockedMinute === null ? "locked-achievement" : ""}`}
              key={achievement.id}
            >
              <h3>{achievement.title}</h3>
              <p>{achievement.description}</p>
              <span className="muted">
                {achievement.unlockedMinute === null
                  ? "Not yet unlocked"
                  : `Unlocked · Day ${dayNumber(achievement.unlockedMinute)}`}
              </span>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}

export function RankingsApp({ envelope }: { envelope: SaveEnvelope }) {
  const rankings = getCityRankings(envelope.gameState);
  return (
    <section className="page-content" aria-labelledby="rankings-heading">
      <p className="eyebrow">VICE-NET / PUBLIC RECORDS</p>
      <h1 id="rankings-heading">San Palmera rankings</h1>
      <p className="intro">
        A citywide estimate based on visible holdings and district influence.
        Rival cash balances remain private.
      </p>
      <div className="city-ranking-list">
        {rankings.map((row) => (
          <article
            className={`panel city-ranking ${row.isPlayer ? "player-ranking" : ""}`}
            key={row.organizationId}
          >
            <div className="city-ranking-heading">
              <h2>{row.name}</h2>
              {row.isPlayer && (
                <span className="status-chip">Your position</span>
              )}
            </div>
            <dl>
              <div>
                <dt>Estimated wealth</dt>
                <dd>
                  {row.estimatedWealth} · #{row.wealthRank}
                </dd>
              </div>
              <div>
                <dt>Visible holdings</dt>
                <dd>
                  {row.holdings} · #{row.holdingsRank}
                </dd>
              </div>
              <div>
                <dt>Combined district share</dt>
                <dd>
                  {row.influencePercent}% · #{row.influenceRank}
                </dd>
              </div>
            </dl>
          </article>
        ))}
      </div>
      <p className="muted">
        Rankings are simulated from the current saved city state. There is no
        online leaderboard.
      </p>
    </section>
  );
}

function toRoman(value: number): string {
  return (
    ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"][value] ??
    String(value)
  );
}

function dayNumber(minute: number): number {
  return Math.floor(minute / 1_440) + 1;
}

function formatMoney(cents: number): string {
  return `$${Math.floor(cents / 100).toLocaleString("en-US")}.${String(cents % 100).padStart(2, "0")}`;
}
