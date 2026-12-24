// Page de configuration "Tout Pile" : noms d'équipes, couleurs, tolérance par défaut.
// Jeu 100% local (pass-and-play sur un seul appareil) : pas d'identité joueur, pas de session.

import { useNavigate } from "react-router-dom";
import PlayerAvatar from "../../../components/shared/PlayerAvatar";
import BackToHubButton from "../../../hub/BackToHubButton";
import { APPROX_PERCENT } from "../config/scoring";
import { useGameStore, type TeamId } from "../store/gameStore";
import GameTitle from "../../../hub/GameTitle";

const COLORS = [
  { value: "#e74c3c", name: "Rouge" },
  { value: "#3498db", name: "Bleu" },
  { value: "#2ecc71", name: "Vert" },
  { value: "#f39c12", name: "Orange" },
  { value: "#9b59b6", name: "Violet" },
  { value: "#1abc9c", name: "Turquoise" },
  { value: "#e67e22", name: "Orange foncé" },
  { value: "#34495e", name: "Bleu nuit" },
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
          {COLORS.map(({ value, name }) => (
            <button
              key={value}
              type="button"
              aria-label={name}
              aria-pressed={team.color === value}
              className={`color-btn ${team.color === value ? "selected" : ""}`}
              style={{ background: value }}
              onClick={() => setTeamColor(id, value)}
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
  const startGame = useGameStore((s) => s.startGame);

  function handleStart() {
    startGame();
    navigate("/tout-pile/game");
  }

  return (
    <main className="page">
      <BackToHubButton />

      <GameTitle game="tout-pile">🎯 Tout Pile</GameTitle>
      <p className="subtitle">
        Une équipe donne un nombre, l'autre devine si la vraie réponse est plus, moins, ou pile —
        sur un seul écran, passé de main en main.
      </p>

      <TeamSetupCard id="a" defaultLabel="A" />
      <TeamSetupCard id="b" defaultLabel="B" />

      <section className="card">
        <p className="hint">
          Chaque question indique si la réponse doit être exacte (années, petits nombres) ou
          juste à {APPROX_PERCENT} % près.
        </p>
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
