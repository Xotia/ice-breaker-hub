// Accueil "Time's Up" : équipes et durée du tour.
// Jeu 100 % local (un seul téléphone) : pas d'identité joueur, pas de session.

import { useNavigate } from "react-router-dom";
import BackToHubButton from "../../../hub/BackToHubButton";
import { MAX_TEAMS, MIN_TEAMS } from "../lib/logic";
import { TURN_SECONDS_OPTIONS, useGameStore } from "../store/gameStore";
import GameTitle from "../../../hub/GameTitle";

export default function HomePage() {
  const navigate = useNavigate();
  const { teamCount, teamNames, turnSeconds, setTeamCount, setTeamName, setTurnSeconds, start } =
    useGameStore();

  function handleStart() {
    start();
    navigate("/times-up/game");
  }

  const teamCounts = Array.from({ length: MAX_TEAMS - MIN_TEAMS + 1 }, (_, i) => MIN_TEAMS + i);

  return (
    <main className="page">
      <BackToHubButton />

      <GameTitle game="times-up">⏱️ Time's Up</GameTitle>
      <p className="subtitle">
        Trois manches : description libre, un seul mot, puis mime. Les cartes trouvées à la
        première reviennent aux deux suivantes. Un seul téléphone, passé de main en main.
      </p>

      <section className="card">
        <div className="field">
          <span className="field-label">Nombre d'équipes</span>
          <div className="btn-group">
            {teamCounts.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={teamCount === n}
                className={`btn ${teamCount === n ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setTeamCount(n)}
              >
                {n} équipes
              </button>
            ))}
          </div>
        </div>

        {teamNames.slice(0, teamCount).map((name, i) => (
          <label key={i} className="field">
            <span>Nom de l'équipe {i + 1}</span>
            <input
              type="text"
              value={name}
              maxLength={20}
              onChange={(e) => setTeamName(i, e.target.value)}
            />
          </label>
        ))}
      </section>

      <section className="card">
        <div className="field">
          <span className="field-label">Durée d'un tour</span>
          <div className="btn-group">
            {TURN_SECONDS_OPTIONS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={turnSeconds === s}
                className={`btn ${turnSeconds === s ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setTurnSeconds(s)}
              >
                {s} s
              </button>
            ))}
          </div>
        </div>
      </section>

      <button className="btn btn-primary btn-large" onClick={handleStart}>
        Commencer la partie
      </button>
    </main>
  );
}
