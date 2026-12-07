// Page de configuration "Tout Pile" : noms d'équipes, couleurs, tolérance par défaut.
// Jeu 100% local (pass-and-play sur un seul appareil) : pas d'identité joueur, pas de session.

import { useNavigate } from "react-router-dom";
import PlayerAvatar from "../../../components/shared/PlayerAvatar";
import { useGameStore, type TeamId } from "../store/gameStore";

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

interface TeamSetupCardProps {
  id: TeamId;
  defaultLabel: string;
}

function TeamSetupCard({ id, defaultLabel }: TeamSetupCardProps) {
  const team = useGameStore((s) => s.teams[id]);
  const setTeamName = useGameStore((s) => s.setTeamName);
  const setTeamColor = useGameStore((s) => s.setTeamColor);

  return (
    <section className="card">
      <label className="field">
        <span>Nom de l'équipe {defaultLabel}</span>
        <input
          type="text"
          value={team.name}
          placeholder={`Équipe ${defaultLabel}`}
          maxLength={20}
          onChange={(e) => setTeamName(id, e.target.value)}
        />
      </label>

      <div className="field">
        <span>Couleur</span>
        <div className="color-grid">
          {COLORS.map((c) => (
            <button
              key={c}
              className={`color-btn ${team.color === c ? "selected" : ""}`}
              style={{ background: c }}
              onClick={() => setTeamColor(id, c)}
            />
          ))}
        </div>
      </div>

      <PlayerAvatar avatar={team.color} size={32} />
    </section>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const defaultTolerance = useGameStore((s) => s.defaultTolerance);
  const setDefaultTolerance = useGameStore((s) => s.setDefaultTolerance);
  const startGame = useGameStore((s) => s.startGame);

  function handleStart() {
    startGame();
    navigate("/tout-pile/game");
  }

  return (
    <main className="page">
      <button className="btn btn-ghost btn-back-hub" onClick={() => navigate("/")}>
        ← Hub
      </button>

      <h1>🎯 Tout Pile</h1>
      <p className="subtitle">
        Une équipe donne un nombre, l'autre devine si la vraie réponse est plus, moins, ou pile —
        sur un seul écran, passé de main en main.
      </p>

      <TeamSetupCard id="a" defaultLabel="A" />
      <TeamSetupCard id="b" defaultLabel="B" />

      <section className="card">
        <label className="field">
          <span>Tolérance par défaut (0 = réponse exacte)</span>
          <input
            type="number"
            min={0}
            value={defaultTolerance}
            onChange={(e) => setDefaultTolerance(Math.max(0, Number(e.target.value) || 0))}
          />
        </label>
      </section>

      <button className="btn btn-primary btn-large" onClick={handleStart}>
        Commencer la partie
      </button>

      <button className="btn btn-ghost" onClick={() => navigate("/tout-pile/flags")}>
        🚩 Questions signalées
      </button>
    </main>
  );
}
