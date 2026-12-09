// Récapitulatif de fin de manche accessible en page dédiée (`/results`).
//
// Le déroulé normal reste sur la page de jeu (GamePage gère la phase
// ROUND_RESULTS en panneau). Cette page réutilise les mêmes composants pour
// offrir une vue autonome des derniers résultats à partir du store ; sans
// manche terminée en mémoire, elle renvoie vers la partie en cours.

import { useNavigate, useParams } from 'react-router-dom';
import { UndercoverPhase } from '@undercover/shared';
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
  const revealedRound = useGameStore((s) => s.revealedRound);
  const revealedRoles = useGameStore((s) => s.revealedRoles);
  const winner = useGameStore((s) => s.winner);
  const scores = useGameStore((s) => s.scores);
  const departedPlayers = useGameStore((s) => s.departedPlayers);

  const hasResults =
    round?.phase === UndercoverPhase.ROUND_RESULTS &&
    revealedRound !== null &&
    revealedRoles.length > 0;

  if (!hasResults || !revealedRound) {
    return (
      <main className="page">
        <h1>Résultats</h1>
        <p className="hint">Aucune manche terminée à afficher pour l'instant.</p>
        <button
          className="btn btn-primary"
          onClick={() => navigate(`/undercover/session/${sessionId}/game`)}
        >
          Retour à la partie
        </button>
      </main>
    );
  }

  return (
    <main className="page">
      <h1>Résultats</h1>
      <RoundReveal
        round={revealedRound}
        roles={revealedRoles}
        players={[...players, ...departedPlayers]}
        winner={winner}
      />
      <Scoreboard scores={scores} players={players} currentPlayerId={playerId} />
    </main>
  );
}
