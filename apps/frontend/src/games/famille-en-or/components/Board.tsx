// Vue « tableau », montrée aux joueurs. Une réponse masquée n'a ni texte ni
// points dans le DOM : ce composant ne les lit pas. La question n'apparaît
// qu'une fois la main donnée, pour ne pas la dévoiler avant le face-à-face.

import { currentQuestion, otherTeam, roundSummary, type GameState } from "../lib/logic";
import StatusPanel from "./StatusPanel";

function message(game: GameState): string {
  if (game.phase === "faceoff") return "Face-à-face : écoutez la question.";
  if (game.phase === "steal" && game.control !== null) {
    return `Vol : une seule réponse pour ${game.teams[otherTeam(game.control)]}.`;
  }
  return roundSummary(game);
}

export default function Board({ game }: { game: GameState }) {
  const question = currentQuestion(game);
  const rows = Math.ceil(question.answers.length / 2);

  return (
    <>
      <StatusPanel game={game} />
      {game.phase !== "faceoff" && <p className="feo-board-question">{question.text}</p>}
      <p className="feo-board-message" role="status">
        {message(game)}
      </p>
      <ol className="feo-board-answers" style={{ gridTemplateRows: `repeat(${rows}, auto)` }}>
        {game.answers.map((state, i) => (
          <li key={i} className={`feo-slot feo-slot-${state}`} data-testid="case">
            <span className="feo-num">{i + 1}</span>
            {state === "hidden" ? (
              <span className="feo-slot-text">Réponse masquée</span>
            ) : (
              <>
                <span className="feo-slot-text">
                  {question.answers[i].text}
                  {state === "shown" && <small> (sans points)</small>}
                </span>
                <span className="feo-points">{question.answers[i].points}</span>
              </>
            )}
          </li>
        ))}
      </ol>
    </>
  );
}
