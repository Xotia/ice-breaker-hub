// Accueil "Une famille en or" : noms des équipes, nombre de manches et règle.
// Jeu 100 % local (l'appareil de l'animateur) : pas d'identité, pas de session.

import { useNavigate } from "react-router-dom";
import BackToHubButton from "../../../hub/BackToHubButton";
import { MAX_ROUNDS, type Rule } from "../lib/logic";
import { useGameStore } from "../store/gameStore";
import GameTitle from "../../../hub/GameTitle";

const RULES: { id: Rule; label: string; text: string }[] = [
  {
    id: "emission",
    label: "Règle de l'émission",
    text: "Une équipe garde la main jusqu'à 3 fautes, puis l'autre peut voler la cagnotte.",
  },
  {
    id: "alternance",
    label: "Chacun son tour",
    text: "La main change après chaque réponse ; chacun garde ses points, 3 fautes et l'équipe s'arrête.",
  },
];

export default function HomePage() {
  const navigate = useNavigate();
  const { teamNames, rounds, rule, setTeamName, setRounds, setRule, start } = useGameStore();

  function handleStart() {
    start();
    navigate("/famille-en-or/game");
  }

  return (
    <main className="page feo">
      <BackToHubButton />

      <GameTitle game="famille-en-or">Une famille en or</GameTitle>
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
        <div className="field" role="group" aria-labelledby="feo-regle">
          <span className="field-label" id="feo-regle">
            Règle
          </span>
          {RULES.map(({ id, label, text }) => (
            <div key={id} className="feo-rule">
              <button
                type="button"
                aria-pressed={rule === id}
                aria-describedby={`feo-regle-${id}`}
                className={`btn ${rule === id ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setRule(id)}
              >
                {label}
              </button>
              <p className="hint" id={`feo-regle-${id}`}>
                {text}
              </p>
            </div>
          ))}
        </div>
        <p className="hint">Les points sont fixés par le jeu : ce n'est pas un sondage.</p>
      </section>

      <button type="button" className="btn btn-primary btn-large" onClick={handleStart}>
        Commencer la partie
      </button>
    </main>
  );
}
