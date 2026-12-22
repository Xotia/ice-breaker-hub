// Accueil "Une famille en or" : noms des équipes et nombre de manches.
// Jeu 100 % local (l'appareil de l'animateur) : pas d'identité, pas de session.

import { useNavigate } from "react-router-dom";
import BackToHubButton from "../../../hub/BackToHubButton";
import { MAX_ROUNDS } from "../lib/logic";
import { useGameStore } from "../store/gameStore";

export default function HomePage() {
  const navigate = useNavigate();
  const { teamNames, rounds, setTeamName, setRounds, start } = useGameStore();

  function handleStart() {
    start();
    navigate("/famille-en-or/game");
  }

  return (
    <main className="page feo">
      <BackToHubButton />

      <h1>Une famille en or</h1>
      <p className="subtitle">
        Deux équipes, un animateur qui garde cet appareil et révèle les réponses.
      </p>

      <section className="card">
        {([0, 1] as const).map((team) => (
          <label key={team} className="field">
            <span>Nom de l'équipe {team + 1}</span>
            <input
              type="text"
              value={teamNames[team]}
              maxLength={20}
              onChange={(e) => setTeamName(team, e.target.value)}
            />
          </label>
        ))}
        <label className="field">
          <span>Nombre de manches</span>
          <select value={rounds} onChange={(e) => setRounds(Number(e.target.value))}>
            {Array.from({ length: MAX_ROUNDS }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <p className="hint">Les points sont fixés par le jeu : ce n'est pas un sondage.</p>
      </section>

      <button type="button" className="btn btn-primary btn-large" onClick={handleStart}>
        Commencer la partie
      </button>
    </main>
  );
}
