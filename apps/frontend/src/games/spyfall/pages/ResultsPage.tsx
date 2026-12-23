// Récapitulatif de fin de manche accessible en page dédiée (`/results`).
//
// Le déroulé normal d'une partie reste sur la page de jeu (GamePage gère la phase
// ROUND_RESULTS en panneau, cohérent avec VOTE / BONUS_GUESS). Cette page réutilise
// les mêmes composants pour offrir une vue autonome des derniers résultats à partir
// du store ; sans manche terminée en mémoire, elle renvoie vers la partie en cours.

import { useNavigate, useParams } from 'react-router-dom';
import { SpyfallPhase } from '@spyfall/shared';
import { useAuth } from '../../../hub/AuthContext';
import { useGameStore } from '../store/gameStore';
import RoundReveal from '../components/RoundReveal';
import Scoreboard from '../components/Scoreboard';

export default function ResultsPage() {
  const { id: sessionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { playerId } = useAuth();

  const round = useGameStore((s) => s.round);
  const players = useGameStore((s) => s.players);
  const revealedRoles = useGameStore((s) => s.revealedRoles);
  const voteResult = useGameStore((s) => s.voteResult);
  const scores = useGameStore((s) => s.scores);
  const departedPlayers = useGameStore((s) => s.departedPlayers);

  const hasResults =
    round?.phase === SpyfallPhase.ROUND_RESULTS && revealedRoles.length > 0;

  if (!hasResults || !round) {
    return (
      <main className="page">
        <h1>Résultats</h1>
        <p className="hint">Aucune manche terminée à afficher pour l'instant.</p>
        <button
          className="btn btn-primary"
          onClick={() => navigate(`/spyfall/session/${sessionId}/game`)}
        >
          Retour à la partie
        </button>
      </main>
    );
  }

  return (
    <main className="page sf-page">
      <h1>Résultats</h1>
      <RoundReveal
        round={round}
        roles={revealedRoles}
        players={[...players, ...departedPlayers]}
        voteResult={voteResult}
      />
      <Scoreboard scores={scores} players={players} currentPlayerId={playerId} />
    </main>
  );
}
