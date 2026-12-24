// Accueil "Qui suis-je ?" : joueurs, tours, durée, catégories.
// Jeu 100 % local (un seul téléphone) : pas d'identité joueur, pas de session.

import { useNavigate } from "react-router-dom";
import BackToHubButton from "../../../hub/BackToHubButton";
import { CATEGORIES } from "../../times-up/data/cards";
import { MAX_PLAYERS, MIN_PLAYERS } from "../lib/logic";
import {
  TURNS_PER_PLAYER_OPTIONS,
  TURN_SECONDS_OPTIONS,
  deckFor,
  useGameStore,
} from "../store/gameStore";
import GameTitle from "../../../hub/GameTitle";

function Choice({
  label,
  options,
  value,
  format,
  onChange,
}: {
  label: string;
  options: readonly number[];
  value: number;
  format: (n: number) => string;
  onChange: (n: number) => void;
}) {
  return (
    <div className="field" role="group" aria-label={label}>
      <span className="field-label">{label}</span>
      <div className="btn-group">
        {options.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            className={`btn ${value === n ? "btn-primary" : "btn-secondary"}`}
            onClick={() => onChange(n)}
          >
            {format(n)}
          </button>
        ))}
      </div>
    </div>
  );
}

const PLAYER_COUNTS = Array.from(
  { length: MAX_PLAYERS - MIN_PLAYERS + 1 },
  (_, i) => MIN_PLAYERS + i,
);

export default function HomePage() {
  const navigate = useNavigate();
  const {
    playerCount,
    playerNames,
    turnsPerPlayer,
    turnSeconds,
    categories,
    setPlayerCount,
    setPlayerName,
    setTurnsPerPlayer,
    setTurnSeconds,
    toggleCategory,
    start,
  } = useGameStore();
  const cardCount = deckFor(categories).length;

  function handleStart() {
    start();
    navigate("/qui-suis-je/game");
  }

  return (
    <main className="page qsj">
      <BackToHubButton />

      <GameTitle game="qui-suis-je">Qui suis-je ?</GameTitle>
      <p className="subtitle">
        Pose le téléphone devant toi, écran vers les autres : ils te font deviner le personnage.
      </p>

      <section className="card">
        <Choice
          label="Nombre de joueurs"
          options={PLAYER_COUNTS}
          value={playerCount}
          format={String}
          onChange={setPlayerCount}
        />
        {playerNames.slice(0, playerCount).map((name, i) => (
          <label key={i} className="field">
            <span>Nom du joueur {i + 1}</span>
            <input
              type="text"
              value={name}
              maxLength={20}
              onChange={(e) => setPlayerName(i, e.target.value)}
            />
          </label>
        ))}
      </section>

      <section className="card">
        <Choice
          label="Tours par joueur"
          options={TURNS_PER_PLAYER_OPTIONS}
          value={turnsPerPlayer}
          format={(n) => `${n} tour${n > 1 ? "s" : ""}`}
          onChange={setTurnsPerPlayer}
        />
        <Choice
          label="Durée d'un tour"
          options={TURN_SECONDS_OPTIONS}
          value={turnSeconds}
          format={(n) => `${n} s`}
          onChange={setTurnSeconds}
        />
      </section>

      <fieldset className="card">
        <legend className="field-label">Catégories</legend>
        {CATEGORIES.map((c) => (
          <label key={c.id} className="qsj-check">
            <input
              type="checkbox"
              checked={categories.includes(c.id)}
              onChange={() => toggleCategory(c.id)}
            />
            {c.label} ({c.cards.length})
          </label>
        ))}
        <p className="hint" role="status">
          {cardCount === 0
            ? "Coche au moins une catégorie."
            : `${cardCount} cartes. Une carte vue ne revient pas ; paquet vide, partie finie.`}
        </p>
      </fieldset>

      <button
        className="btn btn-primary btn-large"
        onClick={handleStart}
        disabled={cardCount === 0}
      >
        Commencer la partie
      </button>
    </main>
  );
}
