import { useParams, useNavigate } from "react-router-dom";
import { useGameStore } from "../store/gameStore";
import PlayerAvatar from "../../../components/shared/PlayerAvatar";

export default function ResultsPage() {
  const { id: sessionId } = useParams<{ id: string; gameId: string }>();
  const navigate = useNavigate();
  const { finalScores, endedTurns, players } = useGameStore();

  if (!finalScores) {
    return (
      <div className="page">
        <p>Résultats non disponibles.</p>
        <button
          className="btn btn-ghost"
          onClick={() => navigate(`/fauxculte/session/${sessionId}/lobby`)}
        >
          ← Retour au lobby
        </button>
      </div>
    );
  }

  const sorted = [...finalScores].sort((a, b) => b.score - a.score);
  const maxScore = sorted[0]?.score ?? 0;
  const winners = sorted.filter((s) => s.score === maxScore);
  const isExAequo = winners.length > 1;

  return (
    <div className="page results-page">
      <h1>🏆 Résultats de la partie</h1>

      {isExAequo ? (
        <div className="exaequo-banner">
          🥇 Ex-æquo ! {winners.map((w) => w.pseudo).join(" & ")}
        </div>
      ) : (
        <div className="winner-banner">🥇 Vainqueur : {winners[0]?.pseudo}</div>
      )}

      <div className="card">
        <h2>🏅 Classement</h2>
        <table className="scores-table">
          <thead>
            <tr>
              <th>Rang</th>
              <th>Joueur</th>
              <th>Score</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((s, i) => (
              <tr
                key={s.playerId}
                className={s.score === maxScore ? "winner-row" : ""}
              >
                <td>{i + 1}</td>
                <td>
                  <PlayerAvatar avatar={s.avatar} size={22} /> {s.pseudo}
                </td>
                <td>
                  <strong>{s.score}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {endedTurns.length > 0 && (
        <div className="card">
          <h2>🎬 Cartes jouées</h2>
          <ol className="turns-list">
            {endedTurns.map((turn) => {
              const winner = players.find((p) => p.id === turn.winnerId);
              return (
                <li key={turn.id} className="turn-item">
                  <p className="turn-critique">« {turn.card?.critique} »</p>
                  <p className="turn-answer">
                    🎯 <strong>{turn.card?.answer}</strong>
                    {winner ? (
                      <span className="turn-winner">
                        {" "}
                        — <PlayerAvatar avatar={winner.avatar} size={18} />{" "}
                        {winner.pseudo}
                      </span>
                    ) : (
                      <span className="turn-no-winner">
                        {" "}
                        — Personne n'a trouvé
                      </span>
                    )}
                  </p>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <div className="btn-group">
        <button
          className="btn btn-primary"
          onClick={() => navigate(`/fauxculte/session/${sessionId}/lobby`)}
        >
          🔄 Nouvelle partie
        </button>
        <button
          className="btn btn-ghost"
          onClick={() => navigate(`/fauxculte/session/${sessionId}/history`)}
        >
          📜 Historique
        </button>
      </div>
    </div>
  );
}
