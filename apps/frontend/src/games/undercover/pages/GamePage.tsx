// Page de jeu Undercover : révélation du rôle, tours d'indices (à voix haute), vote,
// devinette Mr. White et résultats de manche.
//
// Machine à états (phases pilotées par le serveur, aucun timer côté serveur) :
//   ROLE_REVEAL   → affichage transitoire du rôle privé ; bascule automatique
//                   vers DESCRIPTION dès le `PHASE_CHANGED` suivant (pas
//                   d'action hôte, contrairement à Spyfall qui a un bouton
//                   « démarrer la discussion »).
//   DESCRIPTION   → ordre de parole ; indices donnés à voix haute, l'hôte
//                   (même éliminé) clique « Passer au vote ».
//   VOTE          → grille de vote ; résolution 100% automatique côté serveur.
//   MRWHITE_GUESS → Mr. White (éliminé) tente de deviner le mot civil.
//   ROUND_RESULTS → révélation complète (mots, rôles, vainqueur) + classement
//                   + bouton hôte « Manche suivante ».
//
// Le socket et la room sont normalement déjà actifs (connexion établie au
// lobby et non fermée). On les rétablit défensivement au cas où la page
// serait chargée directement (deep-link / rechargement) — la resynchronisation
// (`ROUND_STARTED` réémis ciblé) reconstruit alors le statut cumulé complet
// des éliminations, pas seulement la dernière.

import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { UndercoverEvents, UndercoverPhase } from '@undercover/shared';
import { useAuth } from '../../../hub/AuthContext';
import { connection, socket } from '../services/socket';
import ConnectionOverlay from '../../../hub/ConnectionOverlay';
import { EndGameControl, LeaveGameDoor } from '../../../hub/GameExitControls';
import HostChangeNotice from '../../../hub/HostChangeNotice';
import { useGameStore } from '../store/gameStore';
import { useSocketEvents } from '../hooks/useSocketEvents';
import ErrorBanner from '../components/ErrorBanner';
import RoleCard from '../components/RoleCard';
import DescriptionPanel from '../components/DescriptionPanel';
import VotePanel from '../components/VotePanel';
import VoteResolvedBanner from '../components/VoteResolvedBanner';
import MrWhiteGuessPanel from '../components/MrWhiteGuessPanel';
import MrWhiteGuessMessage from '../components/MrWhiteGuessMessage';
import ConfigForm from '../components/ConfigForm';
import { MIN_PLAYERS, isConfigValid } from '../lib/config';
import RoundReveal from '../components/RoundReveal';
import Scoreboard from '../components/Scoreboard';
import GameEndedScreen from '../components/GameEndedScreen';

export default function GamePage() {
  const { id: sessionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { playerId } = useAuth();

  const round = useGameStore((s) => s.round);
  const myRole = useGameStore((s) => s.myRole);
  const players = useGameStore((s) => s.players);
  const isHost = useGameStore((s) => s.isHost);
  const eliminatedPlayerIds = useGameStore((s) => s.eliminatedPlayerIds);
  const voteState = useGameStore((s) => s.voteState);
  const revealedRound = useGameStore((s) => s.revealedRound);
  const revealedRoles = useGameStore((s) => s.revealedRoles);
  const winner = useGameStore((s) => s.winner);
  const scores = useGameStore((s) => s.scores);
  const departedPlayers = useGameStore((s) => s.departedPlayers);
  const gameEnded = useGameStore((s) => s.gameEnded);
  const hostNotice = useGameStore((s) => s.hostNotice);
  const config = useGameStore((s) => s.config);

  // Branche tous les listeners WebSocket (met à jour le store).
  useSocketEvents();

  // Sans identité, retour à l'accueil. Sinon, rétablit la connexion si besoin.
  useEffect(() => {
    if (!playerId || !sessionId) {
      navigate('/undercover');
      return;
    }
    connection.enter(playerId, sessionId);
  }, [playerId, sessionId, navigate]);

  function handleNextRound() {
    if (!sessionId) return;
    socket.emit(UndercoverEvents.NEXT_ROUND, { sessionId });
  }

  /** Départ enregistré côté serveur : on quitte la connexion et on revient à l'accueil. */
  function handleLeft() {
    connection.leave();
    useGameStore.getState().reset();
    navigate('/undercover');
  }

  const exitControls = sessionId && isHost && (
    <div className="lobby-footer">
      <EndGameControl connection={connection} sessionId={sessionId} />
    </div>
  );

  if (gameEnded) {
    return <GameEndedScreen />;
  }

  // Manche non encore reçue, ou rôle privé pas encore arrivé (ex : rechargement
  // direct de la page, ou arrivée en cours de manche).
  if (!round || !myRole || !playerId) {
    return (
      <main className="page">
        {sessionId && (
          <LeaveGameDoor connection={connection} sessionId={sessionId} onLeft={handleLeft} />
        )}
        <ConnectionOverlay connection={connection} />
        <h1>Partie en cours</h1>
        <p className="hint">Chargement de votre rôle…</p>
        {exitControls}
      </main>
    );
  }

  const isEliminated = myRole.eliminated;
  // Après des départs, la configuration peut ne plus convenir : l'hôte la
  // corrige ici, avant la manche suivante.
  const configOk = isConfigValid(config, players.length);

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
        <h1>Manche {round.roundNumber}</h1>
      </div>

      <VoteResolvedBanner players={players} />

      {/* Dans les résultats, c'est `RoundReveal` qui l'affiche. */}
      {round.phase !== UndercoverPhase.ROUND_RESULTS && (
        <MrWhiteGuessMessage guess={round.mrWhiteGuess} />
      )}

      {round.phase === UndercoverPhase.ROLE_REVEAL && <RoleCard role={myRole} />}

      {/* Le rôle/mot du joueur reste épinglé (variante compacte) pendant tout
          le reste de la manche : ROLE_REVEAL n'est affiché que quelques
          centaines de ms (bascule serveur automatique, sans timer ni bouton
          hôte), donc sans ceci le joueur perdrait son mot de vue dès le
          premier PHASE_CHANGED. */}
      {(round.phase === UndercoverPhase.DESCRIPTION ||
        round.phase === UndercoverPhase.VOTE ||
        round.phase === UndercoverPhase.MRWHITE_GUESS) && (
        <RoleCard role={myRole} compact />
      )}

      {round.phase === UndercoverPhase.DESCRIPTION && (
        <DescriptionPanel
          players={players}
          roundId={round.id}
          turnNumber={round.currentTurnNumber}
          turnOrder={round.turnOrder}
          eliminatedPlayerIds={eliminatedPlayerIds}
          isEliminated={isEliminated}
          isHost={isHost}
        />
      )}

      {round.phase === UndercoverPhase.VOTE && (
        <VotePanel
          players={players}
          currentPlayerId={playerId}
          roundId={round.id}
          turnNumber={round.currentTurnNumber}
          voteState={voteState}
          eliminatedPlayerIds={eliminatedPlayerIds}
          isEliminated={isEliminated}
        />
      )}

      {round.phase === UndercoverPhase.MRWHITE_GUESS && (
        <MrWhiteGuessPanel
          isMrWhite={myRole.role === 'MRWHITE'}
          roundId={round.id}
        />
      )}

      {round.phase === UndercoverPhase.ROUND_RESULTS && (
        <>
          {revealedRound ? (
            <RoundReveal
              round={revealedRound}
              roles={revealedRoles}
              players={[...players, ...departedPlayers]}
              winner={winner}
            />
          ) : (
            <p className="hint">Chargement des résultats de la manche…</p>
          )}
          <Scoreboard scores={scores} players={players} currentPlayerId={playerId} />
          {isHost && !configOk && players.length >= MIN_PLAYERS && sessionId && (
            <ConfigForm
              sessionId={sessionId}
              config={config}
              playerCount={players.length}
            />
          )}
          <section className="card">
            {isHost ? (
              <button
                className="btn btn-primary"
                onClick={handleNextRound}
                disabled={!configOk}
              >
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
