import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../../hub/AuthContext";

const AVATARS = [
  "🎬",
  "🎥",
  "🍿",
  "🎭",
  "🎞️",
  "🌟",
  "🎤",
  "🔍",
  "🦁",
  "🤖",
  "🧠",
  "👻",
  "🦊",
  "🐉",
  "🌈",
  "🔥",
];
const COLORS = [
  "#e74c3c",
  "#3498db",
  "#2ecc71",
  "#f39c12",
  "#9b59b6",
  "#1abc9c",
  "#e67e22",
  "#34495e",
];

export default function HomePage() {
  const navigate = useNavigate();
  const { setIdentity, pseudo: savedPseudo, avatar: savedAvatar } = useAuth();

  const [pseudo, setPseudo] = useState(savedPseudo);
  const [avatar, setAvatar] = useState(savedAvatar || "🎬");
  const [joinId, setJoinId] = useState("");
  const [mode, setMode] = useState<"choose" | "join">("choose");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function createSession() {
    if (!pseudo.trim()) {
      setError("Choisis un pseudo");
      return;
    }
    setLoading(true);
    try {
      const sessionRes = await fetch("http://localhost:3000/sessions", {
        method: "POST",
      });
      const session = await sessionRes.json();

      const playerRes = await fetch(
        `http://localhost:3000/sessions/${session.id}/players`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pseudo: pseudo.trim(), avatar }),
        },
      );
      const player = await playerRes.json();

      setIdentity(player.id, session.id, pseudo.trim(), avatar);
      navigate(`/fauxculte/session/${session.id}/lobby`);
    } catch {
      setError("Erreur lors de la création de la session");
    } finally {
      setLoading(false);
    }
  }

  async function joinSession() {
    if (!pseudo.trim()) {
      setError("Choisis un pseudo");
      return;
    }
    if (!joinId.trim()) {
      setError("Saisis un code de session");
      return;
    }
    setLoading(true);
    try {
      const sessionRes = await fetch(
        `http://localhost:3000/sessions/${joinId.trim().toUpperCase()}`,
      );
      if (!sessionRes.ok) {
        setError("Session introuvable");
        setLoading(false);
        return;
      }
      const session = await sessionRes.json();

      const playerRes = await fetch(
        `http://localhost:3000/sessions/${session.id}/players`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pseudo: pseudo.trim(), avatar }),
        },
      );
      const player = await playerRes.json();

      setIdentity(player.id, session.id, pseudo.trim(), avatar);
      navigate(`/fauxculte/session/${session.id}/lobby`);
    } catch {
      setError("Erreur lors de la connexion à la session");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page home-page">
      <button className="btn btn-ghost btn-back-hub" onClick={() => navigate("/")}>
        ← Hub
      </button>
      <h1>🎬 Fausse Culte</h1>
      <p className="subtitle">Le quiz des critiques de films cultes</p>

      <div className="card">
        <label>Ton pseudo</label>
        <input
          type="text"
          placeholder="Ex: Cinéphile42"
          value={pseudo}
          onChange={(e) => setPseudo(e.target.value)}
          maxLength={20}
        />

        <label>Ton avatar</label>
        <div className="avatar-grid">
          {AVATARS.map((a) => (
            <button
              key={a}
              className={`avatar-btn ${avatar === a ? "selected" : ""}`}
              onClick={() => setAvatar(a)}
            >
              {a}
            </button>
          ))}
        </div>
        <div className="color-grid">
          {COLORS.map((c) => (
            <button
              key={c}
              className={`color-btn ${avatar === c ? "selected" : ""}`}
              style={{ background: c }}
              onClick={() => setAvatar(c)}
            />
          ))}
        </div>

        {error && <p className="error">{error}</p>}

        {mode === "choose" && (
          <div className="btn-group">
            <button
              className="btn btn-primary"
              onClick={createSession}
              disabled={loading}
            >
              {loading ? "Création…" : "🆕 Créer une session"}
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => {
                setMode("join");
                setError("");
              }}
            >
              🔗 Rejoindre une session
            </button>
          </div>
        )}

        {mode === "join" && (
          <>
            <label>Code de session</label>
            <input
              type="text"
              placeholder="Ex: A1B2C3D4"
              value={joinId}
              onChange={(e) => setJoinId(e.target.value.toUpperCase())}
              maxLength={8}
            />
            <div className="btn-group">
              <button
                className="btn btn-primary"
                onClick={joinSession}
                disabled={loading}
              >
                {loading ? "Connexion…" : "✅ Rejoindre"}
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => {
                  setMode("choose");
                  setError("");
                }}
              >
                ← Retour
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
