// Page de jeu Rank King. Phases pilotées par le serveur :
//   RANKING → le Roi classe les autres joueurs (thème secret) ; les autres
//             attendent. L'hôte peut annuler la manche (Roi absent).
//   VOTE    → classement montré sans le thème ; les autres votent parmi 4
//             propositions ; chrono facultatif, fin anticipée ou par l'hôte.
//   REVEAL  → thème réel, qui l'a trouvé, points, classement général ; l'hôte
//             lance la manche suivante, ou le classement final.

import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { RankKingEvents, RankKingPhase } from '@rank-king/shared';
import { useAuth } from '../../../hub/AuthContext';
import { connection, socket } from '../services/socket';
import ConnectionOverlay from '../../../hub/ConnectionOverlay';
import { EndGameControl, LeaveGameDoor } from '../../../hub/GameExitControls';
import HostChangeNotice from '../../../hub/HostChangeNotice';
import { useGameStore } from '../store/gameStore';
import { useSocketEvents } from '../hooks/useSocketEvents';
import { useUnlockAudio } from '../../../lib/useCountdown';
import ErrorBanner from '../components/ErrorBanner';
import GameEndedScreen from '../components/GameEndedScreen';
import RankingPanel from '../components/RankingPanel';
import ThemeVotePanel from '../components/ThemeVotePanel';
import RoundResult from '../components/RoundResult';
import Scoreboard from '../components/Scoreboard';

export default function GamePage() {
  const { id: sessionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { playerId } = useAuth();

  const round = useGameStore((s) => s.round);
  const theme = useGameStore((s) => s.theme);
  const roundEnded = useGameStore((s) => s.roundEnded);
  const scores = useGameStore((s) => s.scores);
  const players = useGameStore((s) => s.players);
  const isHost = useGameStore((s) => s.isHost);
  const gameEnded = useGameStore((s) => s.gameEnded);
  const hostNotice = useGameStore((s) => s.hostNotice);

  useSocketEvents();
  useUnlockAudio();

  useEffect(() => {
    if (!playerId || !sessionId) {
      navigate('/rank-king');
      return;
    }
    connection.enter(playerId, sessionId);
  }, [playerId, sessionId, navigate]);

  function handleNextRound() {
    if (!sessionId) return;
    socket.emit(RankKingEvents.NEXT_ROUND, { sessionId });
  }

  function handleSkipRound() {
    if (!sessionId) return;
    socket.emit(RankKingEvents.SKIP_ROUND, { sessionId });
  }

  function handleLeft() {
    connection.leave();
    useGameStore.getState().reset();
    navigate('/rank-king');
  }

  const exitControls = sessionId && isHost && (
    <div className="lobby-footer">
      <EndGameControl connection={connection} sessionId={sessionId} />
    </div>
  );

  if (gameEnded) {
    return <GameEndedScreen />;
  }

  if (!round || !playerId) {
    return (
      <main className="page">
        {sessionId && (
          <LeaveGameDoor connection={connection} sessionId={sessionId} onLeft={handleLeft} />
        )}
        <ConnectionOverlay connection={connection} />
        <h1>Partie en cours</h1>
        <p className="hint">Chargement de la manche…</p>
        {exitControls}
      </main>
    );
  }

  const isKing = round.kingId === playerId;
  const king = players.find((p) => p.id === round.kingId);
  const kingPseudo =
    king?.pseudo ??
    roundEnded?.departedPlayers.find((p) => p.id === round.kingId)?.pseudo ??
    'Le Roi';
  const others = players.filter((p) => p.id !== round.kingId);
  const isLast = roundEnded?.isLast ?? false;

  return (
    <main className="page">
      {sessionId && (
        <LeaveGameDoor connection={connection} sessionId={sessionId} onLeft={handleLeft} />
      )}
      <ConnectionOverlay connection={connection} />
      <ErrorBanner />
      <HostChangeNotice
        visible={hostNotice}
        onDismiss={() => useGameStore.getState().setHostNotice(false)}
      />
      <div className="game-header">
        <h1>
          Manche {round.roundNumber}/{round.totalRounds}
        </h1>
      </div>

      {round.phase === RankKingPhase.RANKING &&
        (isKing ? (
          theme ? (
            <RankingPanel
              roundId={round.id}
              theme={theme}
              players={others}
            />
          ) : (
            <p className="hint">Chargement de votre thème…</p>
          )
        ) : (
          <section className="card">
            <span className="field-label">Le Roi de la manche</span>
            <p className="rk-theme">{kingPseudo}</p>
            <p className="hint">
              {kingPseudo} reçoit un thème secret et classe tous les autres
              joueurs. Ensuite, vous devinerez ce thème.
            </p>
          </section>
        ))}

      {round.phase === RankKingPhase.VOTE && (
        <ThemeVotePanel
          round={round}
          isKing={isKing}
          kingPseudo={kingPseudo}
          voterCount={others.length}
          theme={theme}
          isHost={isHost}
        />
      )}

      {round.phase === RankKingPhase.REVEAL &&
        (roundEnded ? (
          <>
            <RoundResult round={round} ended={roundEnded} players={players} />
            {!roundEnded.cancelled && (
              <Scoreboard
                scores={scores}
                players={players}
                currentPlayerId={playerId}
              />
            )}
          </>
        ) : (
          <p className="hint">Chargement des résultats…</p>
        ))}

      {round.phase === RankKingPhase.REVEAL && (
        <section className="card">
          {isHost ? (
            <button className="btn btn-primary" onClick={handleNextRound}>
              {isLast ? 'Classement final' : 'Manche suivante'}
            </button>
          ) : (
            <p className="hint">
              {isLast
                ? "En attente de l'hôte pour le classement final…"
                : "En attente que l'hôte lance la manche suivante…"}
            </p>
          )}
        </section>
      )}

      {isHost && round.phase === RankKingPhase.RANKING && !isKing && (
        <section className="card">
          <button className="btn btn-ghost" onClick={handleSkipRound}>
            Passer cette manche
          </button>
          <p className="hint">À utiliser si le Roi ne répond plus.</p>
        </section>
      )}

      {exitControls}
    </main>
  );
}
