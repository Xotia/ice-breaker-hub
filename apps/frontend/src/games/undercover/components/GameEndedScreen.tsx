// Écran de fin de partie : classement final de la session (scores cumulés) et
// retour à l'accueil du jeu. Remplace la salle d'attente ou la page de jeu dès
// que le serveur diffuse `game-ended` (ou le renvoie à un joueur qui revient
// sur une partie terminée).

import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../hub/AuthContext';
import { connection } from '../services/socket';
import { useGameStore } from '../store/gameStore';
import Scoreboard from './Scoreboard';

export default function GameEndedScreen() {
  const navigate = useNavigate();
  const { playerId } = useAuth();
  const gameEnded = useGameStore((s) => s.gameEnded);

  if (!gameEnded) return null;

  function handleBackHome() {
    navigate('/undercover');
    connection.leave();
    useGameStore.getState().reset();
  }

  return (
    <main className="page">
      <h1>Fin de la partie</h1>
      <Scoreboard
        scores={gameEnded.scores}
        players={gameEnded.players}
        currentPlayerId={playerId}
      />
      <button className="btn btn-primary" onClick={handleBackHome}>
        Retour à l'accueil
      </button>
    </main>
  );
}
