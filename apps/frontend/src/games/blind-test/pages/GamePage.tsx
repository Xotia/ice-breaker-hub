// Page de jeu Blind Test, pilotée par l'état complet du serveur :
//   animateur → commandes de l'extrait (ouvrir, bonne ou mauvaise réponse,
//               passer, suivant), sans buzzer ;
//   joueur    → un grand buzzer et le classement.
// L'hôte, s'il n'est pas l'animateur, voit « Devenir animateur » quand
// l'animateur est déconnecté. Fin de partie : l'hôte ou l'animateur.

import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BlindTestEvents } from '@blind-test/shared';
import { useAuth } from '../../../hub/AuthContext';
import { connection, socket } from '../services/socket';
import ConnectionOverlay from '../../../hub/ConnectionOverlay';
import { EndGameControl, LeaveGameDoor } from '../../../hub/GameExitControls';
import HostChangeNotice from '../../../hub/HostChangeNotice';
import { useGameStore } from '../store/gameStore';
import { useSocketEvents } from '../hooks/useSocketEvents';
import { buzzerView } from '../lib/buzzerView';
import AnimatorNotice from '../components/AnimatorNotice';
import AnimatorPanel from '../components/AnimatorPanel';
import Buzzer from '../components/Buzzer';
import ErrorBanner from '../components/ErrorBanner';
import GameEndedScreen from '../components/GameEndedScreen';
import Scoreboard from '../components/Scoreboard';

export default function GamePage() {
  const { id: sessionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { playerId } = useAuth();

  const state = useGameStore((s) => s.state);
  const players = useGameStore((s) => s.players);
  const isHost = useGameStore((s) => s.isHost);
  const gameEnded = useGameStore((s) => s.gameEnded);
  const hostNotice = useGameStore((s) => s.hostNotice);
  const animatorNotice = useGameStore((s) => s.animatorNotice);

  useSocketEvents();

  useEffect(() => {
    if (!playerId || !sessionId) {
      navigate('/blind-test');
      return;
    }
    connection.enter(playerId, sessionId);
  }, [playerId, sessionId, navigate]);

  function handleLeft() {
    connection.leave();
    useGameStore.getState().reset();
    navigate('/blind-test');
  }

  if (gameEnded) {
    return <GameEndedScreen />;
  }

  const extract = state?.extract ?? null;
  if (!state || !extract || !playerId) {
    return (
      <main className="page bt-page">
        {sessionId && (
          <LeaveGameDoor connection={connection} sessionId={sessionId} onLeft={handleLeft} />
        )}
        <ConnectionOverlay connection={connection} />
        <h1>Partie en cours</h1>
        <p className="hint">Chargement de l'extrait…</p>
        {sessionId && isHost && (
          <div className="lobby-footer">
            <EndGameControl connection={connection} sessionId={sessionId} />
          </div>
        )}
      </main>
    );
  }

  const isAnimator = state.animatorId === playerId;
  const animator = players.find((p) => p.id === state.animatorId);
  const animatorAway = !!animator && !animator.socketId;

  return (
    <main className="page bt-page">
      {sessionId && (
        <LeaveGameDoor connection={connection} sessionId={sessionId} onLeft={handleLeft} />
      )}
      <ConnectionOverlay connection={connection} />
      <ErrorBanner />
      <HostChangeNotice
        visible={hostNotice}
        onDismiss={() => useGameStore.getState().setHostNotice(false)}
      />
      <AnimatorNotice
        visible={animatorNotice}
        onDismiss={() => useGameStore.getState().setAnimatorNotice(false)}
      />
      <div className="game-header">
        <h1>Extrait {extract.number}</h1>
      </div>

      {isAnimator ? (
        <AnimatorPanel extract={extract} players={players} />
      ) : (
        <>
          <Buzzer
            view={buzzerView(extract, playerId, players)}
            resetKey={`${extract.number}:${extract.phase}:${extract.buzzedBy}`}
            onBuzz={() =>
              socket.emit(BlindTestEvents.BUZZ, {
                extractNumber: extract.number,
              })
            }
          />
          <p className="hint">
            {animator
              ? `${animator.pseudo} lance les extraits depuis son lecteur.`
              : ''}
          </p>
        </>
      )}

      {!isAnimator && isHost && animatorAway && (
        <section className="card">
          <p role="status">L'animateur est déconnecté.</p>
          <button
            className="btn btn-secondary"
            onClick={() =>
              sessionId &&
              socket.emit(BlindTestEvents.BECOME_ANIMATOR, { sessionId })
            }
          >
            Devenir animateur
          </button>
        </section>
      )}
      {!isAnimator && !isHost && animatorAway && (
        <p className="hint" role="status">
          L'animateur est déconnecté : l'extrait reprendra à son retour.
        </p>
      )}

      <Scoreboard
        scores={state.scores}
        players={players}
        currentPlayerId={playerId}
      />

      {sessionId && (isHost || isAnimator) && (
        <div className="lobby-footer">
          <EndGameControl connection={connection} sessionId={sessionId} />
        </div>
      )}
    </main>
  );
}
