import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../../hub/AuthContext";
import { codeInputProps, normalizeCode } from "../../../hub/sessionCode";
import BackToHubButton from "../../../hub/BackToHubButton";
import {
  createSession,
  joinSession,
  sessionExists,
} from "../../../hub/sessionApi";
import { useGameStore } from "../store/gameStore";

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
  // Code présent dans l'adresse : le joueur arrive par le QR code d'une partie.
  const [searchParams] = useSearchParams();
  const invitedCode = searchParams.get("code")?.toUpperCase() ?? "";
  const [joinId, setJoinId] = useState(invitedCode);
  const [mode, setMode] = useState<"choose" | "join">(
    invitedCode ? "join" : "choose",
  );
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  /** Crée le joueur dans la partie et l'emmène au lobby. */
  async function enterSession(sessionId: string) {
    const { playerId } = await joinSession(sessionId, pseudo.trim(), avatar);
    useGameStore.getState().reset();
    setIdentity(playerId, sessionId, pseudo.trim(), avatar);
    navigate(`/fauxculte/session/${sessionId}/lobby`);
  }

  async function submit(findSession: () => Promise<string>) {
    if (pseudo.trim().length < 2) {
      setError("Choisis un pseudo d'au moins 2 caractères");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await enterSession(await findSession());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inattendue.");
    } finally {
      setLoading(false);
    }
  }

  async function findExistingSession(): Promise<string> {
    const code = normalizeCode(joinId);
    if (!code) throw new Error("Saisis un code de session");
    if (!(await sessionExists(code))) throw new Error("Session introuvable");
    return code;
  }

  return (
    <div className="page home-page">
      <BackToHubButton />
      <h1>🎬 Faux-Culte</h1>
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
              onClick={() => submit(() => createSession("fauxculte"))}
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
              placeholder="Code à 5 caractères"
              value={joinId}
              onChange={(e) => setJoinId(e.target.value)}
              {...codeInputProps}
            />
            <div className="btn-group">
              <button
                className="btn btn-primary"
                onClick={() => submit(findExistingSession)}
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
