import type { Decision, JudgedWord } from "@when-i-dream/shared";

const DECISIONS: Record<Decision, { label: string; icon: string }> = {
  found: { label: "Trouvé", icon: "M4 13l5 5L20 6" },
  wrong: { label: "Mauvaise réponse", icon: "M6 6l12 12M18 6L6 18" },
  pass: { label: "Passé", icon: "M4 6l7 6-7 6M13 6l7 6-7 6" },
};

/** The words judged this round, so that everyone can check the arbiter: the last one stands
 *  out, the earlier ones follow in a compact list, most recent first. */
export function JudgedHistory({ history }: { history: JudgedWord[] }) {
  const [last, ...earlier] = [...history].reverse();

  return (
    <section className="history" data-testid="history">
      <h2 className="history__heading">Mots jugés</h2>
      <div aria-live="polite">
        {last ? (
          <div
            className={`history__last history__last--${last.decision}`}
            data-testid="history-entry"
          >
            <Judged {...last} />
          </div>
        ) : (
          <p className="history__empty">Aucun mot jugé pour l'instant.</p>
        )}
      </div>
      {earlier.length > 0 && (
        <ol className="history__list">
          {earlier.map((judged, index) => (
            <li
              key={earlier.length - index}
              className="history__item"
              data-testid="history-entry"
            >
              <Judged {...judged} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Judged({ word, decision }: JudgedWord) {
  const { label, icon } = DECISIONS[decision];
  return (
    <>
      <span className="history__word" data-testid="history-word">
        {word}
      </span>
      <span className="history__decision">
        <svg className="history__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d={icon} />
        </svg>
        <span data-testid="history-decision">{label}</span>
      </span>
    </>
  );
}
