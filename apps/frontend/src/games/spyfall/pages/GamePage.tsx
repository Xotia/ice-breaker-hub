// Page de jeu Spyfall : révélation du rôle, discussion et compte à rebours.
//
// Machine à états (phases pilotées par le serveur) :
//   ROLE_REVEAL → chaque joueur découvre son rôle ; l'hôte lance la discussion.
//   DISCUSSION  → rôle rappelé, chrono s'il est réglé ; l'hôte peut passer au vote.
//   VOTE        → grille de vote ; résolution auto (tous ont voté) ou par l'hôte.
//   BONUS_GUESS → imposteur désigné seulement : résultat du vote + sa devinette.
//   ROUND_RESULTS → révélation de manche (écran dédié à l'étape 10).
//
// Le socket et la room sont normalement déjà actifs (connexion établie au lobby et
// non fermée). On les rétablit défensivement au cas où la page serait chargée
// directement (deep-link / rechargement).

import { useEffect, useSyncExternalStore } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { SpyfallEvents, SpyfallPhase } from '@spyfall/shared';
import { useAuth } from '../../../hub/AuthContext';
import { connection, socket } from '../services/socket';
import ConnectionOverlay from '../../../hub/ConnectionOverlay';
import { EndGameControl, LeaveGameDoor } from '../../../hub/GameExitControls';
import HostChangeNotice from '../../../hub/HostChangeNotice';
import { useGameStore } from '../store/gameStore';
import { useSocketEvents } from '../hooks/useSocketEvents';
import { useLocations } from '../hooks/useLocations';
import { useMarks } from '../hooks/useMarks';
import LocationList from '../components/LocationList';
import PlayerList from '../components/PlayerList';
import RoleCard from '../components/RoleCard';
import Timer from '../components/Timer';
import HostAction from '../components/HostAction';
import VotePanel from '../components/VotePanel';
import VoteResult from '../components/VoteResult';
import BonusGuessPanel from '../components/BonusGuessPanel';
import RoundReveal from '../components/RoundReveal';
import Scoreboard from '../components/Scoreboard';
import { useUnlockAudio } from '../../../lib/useCountdown';
import ErrorBanner from '../components/ErrorBanner';
import GameEndedScreen from '../components/GameEndedScreen';

export default function GamePage() {
  const { id: sessionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { playerId } = useAuth();

  const round = useGameStore((s) => s.round);
  const deadline = useGameStore((s) => s.deadline);
  // Aucun tic une fois la connexion coupée.
  const connected = useSyncExternalStore(connection.subscribe, connection.isReady);
  const myRole = useGameStore((s) => s.myRole);
  const players = useGameStore((s) => s.players);
  const isHost = useGameStore((s) => s.isHost);
  const voteState = useGameStore((s) => s.voteState);
  const voteResult = useGameStore((s) => s.voteResult);
  const revealedRoles = useGameStore((s) => s.revealedRoles);
  const scores = useGameStore((s) => s.scores);
  const departedPlayers = useGameStore((s) => s.departedPlayers);
  const gameEnded = useGameStore((s) => s.gameEnded);
  const hostNotice = useGameStore((s) => s.hostNotice);

  const { locations, failed: locationsFailed, retry: retryLocations } = useLocations();
  const { suspects, crossed, hidden, toggleSuspect, toggleLocation, toggleHidden } = useMarks(
    round?.id,
    playerId,
  );

  // Branche tous les listeners WebSocket (met à jour le store).
  useSocketEvents();
  useUnlockAudio();

  const phase = round?.phase;
  const isImposter = myRole?.isImposter ?? false;

  // Sans identité, retour à l'accueil. Sinon, rétablit la connexion si besoin.
  useEffect(() => {
    if (!playerId || !sessionId) {
      navigate('/spyfall');
      return;
    }
    connection.enter(playerId, sessionId);
  }, [playerId, sessionId, navigate]);

  function handleStartDiscussion() {
    if (!round) return;
    socket.emit(SpyfallEvents.START_DISCUSSION, { roundId: round.id });
  }

  function handleNextRound() {
    if (!sessionId) return;
    socket.emit(SpyfallEvents.NEXT_ROUND, { sessionId });
  }

  /** Départ enregistré côté serveur : on quitte la connexion et on revient à l'accueil. */
  function handleLeft() {
    connection.leave();
    useGameStore.getState().reset();
    navigate('/spyfall');
  }

  const exitControls = sessionId && isHost && (
    <div className="lobby-footer">
      <EndGameControl connection={connection} sessionId={sessionId} />
    </div>
  );

  if (gameEnded) {
    return <GameEndedScreen />;
  }

  // Manche non encore reçue (ex : rechargement direct de la page), ou joueur
  // arrivé en cours de manche : il attend la suivante.
  if (!round || !myRole || !playerId) {
    return (
      <main className="page">
        {sessionId && (
          <LeaveGameDoor connection={connection} sessionId={sessionId} onLeft={handleLeft} />
        )}
        <ConnectionOverlay connection={connection} />
        <ErrorBanner />
        <h1>Partie en cours</h1>
        <p className="hint">Chargement de votre rôle…</p>
        {exitControls}
      </main>
    );
  }

  // Pseudos des joueurs partis, pour la révélation de la manche.
  const everyone = [...players, ...departedPlayers];
  const eliminated = round.eliminatedIds;
  const playing = phase === SpyfallPhase.DISCUSSION || phase === SpyfallPhase.VOTE;

  return (
    <main className="page sf-page">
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
        <h1>Manche {round.roundNumber}</h1>
        {phase === SpyfallPhase.DISCUSSION && deadline && (
          <Timer deadline={deadline} sound={isHost && connected} />
        )}
      </div>

      {phase === SpyfallPhase.DISCUSSION && round.notice && (
        <p className="card sf-notice" role="status">
          {round.notice}
        </p>
      )}
      {playing && eliminated.includes(playerId) && (
        <p className="card sf-notice sf-notice-out">
          Vous êtes éliminé : vous ne votez plus.
        </p>
      )}

      <RoleCard role={myRole} hidden={hidden} onToggleHidden={toggleHidden} />

      {phase === SpyfallPhase.ROLE_REVEAL && (
        <section className="card">
          {isHost ? (
            <button className="btn btn-primary" onClick={handleStartDiscussion}>
              Démarrer la discussion
            </button>
          ) : (
            <p className="hint">En attente que l'hôte lance la discussion…</p>
          )}
        </section>
      )}

      {phase === SpyfallPhase.DISCUSSION && (
        <section className="card">
          <span className="field-label">Joueurs ({players.length})</span>
          <PlayerList
            players={players}
            currentPlayerId={playerId}
            suspects={suspects}
            onToggleSuspect={toggleSuspect}
            eliminated={eliminated}
          />
          <p className="hint">Touchez un joueur pour le marquer suspect. Visible de vous seul.</p>
          <p className="hint">
            Discutez pour démasquer l'imposteur.{' '}
            {deadline
              ? "Le vote démarre à la fin du chrono, ou quand l'hôte le décide."
              : "L'hôte ouvre le vote quand la discussion est finie."}
          </p>
          {isHost && (
            <HostAction
              label="Passer au vote"
              title="Passer au vote ?"
              message="La discussion s'arrête pour tout le monde."
              confirmLabel="Oui, voter"
              onConfirm={() => socket.emit(SpyfallEvents.START_VOTE, { roundId: round.id })}
            />
          )}
        </section>
      )}

      {phase === SpyfallPhase.VOTE && (
        <VotePanel
          players={players}
          currentPlayerId={playerId}
          roundId={round.id}
          isHost={isHost}
          voteState={voteState}
          suspects={suspects}
          eliminated={eliminated}
        />
      )}

      {playing && (
        <LocationList
          locations={locations}
          failed={locationsFailed}
          onRetry={retryLocations}
          crossed={crossed}
          onToggle={toggleLocation}
        />
      )}

      {phase === SpyfallPhase.BONUS_GUESS && (
        <>
          {voteResult && <VoteResult result={voteResult} players={players} />}
          <BonusGuessPanel
            isImposter={isImposter}
            roundId={round.id}
            locations={locations}
            failed={locationsFailed}
            onRetry={retryLocations}
            crossed={crossed}
          />
          {isHost && (
            <HostAction
              label="Passer la devinette"
              title="Passer la devinette ?"
              message="La manche se termine sans point bonus pour l'imposteur."
              confirmLabel="Oui, passer"
              onConfirm={() => socket.emit(SpyfallEvents.SKIP_GUESS, { roundId: round.id })}
            />
          )}
        </>
      )}

      {phase === SpyfallPhase.ROUND_RESULTS && (
        <>
          <RoundReveal
            round={round}
            roles={revealedRoles}
            players={everyone}
            voteResult={voteResult}
          />
          <Scoreboard scores={scores} players={players} currentPlayerId={playerId} />
          <section className="card">
            {isHost ? (
              <button className="btn btn-primary" onClick={handleNextRound}>
                Manche suivante
              </button>
            ) : (
              <p className="hint">En attente que l'hôte lance la manche suivante…</p>
            )}
          </section>
        </>
      )}

      {exitControls}
    </main>
  );
}
