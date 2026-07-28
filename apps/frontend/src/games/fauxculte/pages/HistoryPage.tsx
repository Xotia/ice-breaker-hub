import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";

interface GameSummary {
  id: string;
  status: string;
  startedAt?: string;
  endedAt?: string;
  nbCards: number;
}

export default function HistoryPage() {
  const { id: sessionId } = useParams<{ id: string }>();
  const [games, setGames] = useState<GameSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!sessionId) return;
    fetch(`http://localhost:3000/sessions/${sessionId}`)
      .then((r) => r.json())
      .then((session) => {
        setGames(
          (session.games ?? []).filter(
            (g: GameSummary) => g.status === "ended",
          ),
        );
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [sessionId]);

  if (loading)
    return (
      <div className="page">
        <p>Chargement…</p>
      </div>
    );

  return (
    <div className="page history-page">
      <h1>📜 Historique de la session</h1>
      <p className="session-id-badge">
        Session : <strong>{sessionId}</strong>
      </p>

      {games.length === 0 ? (
        <p>Aucune partie terminée pour cette session.</p>
      ) : (
        <ul className="history-list">
          {games.map((g, i) => (
            <li key={g.id} className="card history-item">
              <span>Partie {i + 1}</span>
              <span>{g.nbCards} cartes</span>
              <span>
                {g.endedAt ? new Date(g.endedAt).toLocaleString("fr-FR") : "—"}
              </span>
            </li>
          ))}
        </ul>
      )}

      <Link className="btn btn-ghost" to={`/fauxculte/session/${sessionId}/lobby`}>
        ← Retour au lobby
      </Link>
    </div>
  );
}
