// Salle d'attente Blind Test : code partageable, personnes présentes en temps
// réel. Le créateur est l'animateur : lui seul lance. Tous partent vers la page
// de jeu dès que le premier extrait est lancé.

import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BlindTestEvents } from '@blind-test/shared';
import { useAuth } from '../../../hub/AuthContext';
import { connection, socket } from '../services/socket';
import ConnectionOverlay from '../../../hub/ConnectionOverlay';
import { EndGameControl, LeaveGameDoor } from '../../../hub/GameExitControls';
import HostChangeNotice from '../../../hub/HostChangeNotice';
import InvitePanel from '../../../hub/InvitePanel';
import { useGameStore } from '../store/gameStore';
import { useSocketEvents } from '../hooks/useSocketEvents';
import AnimatorNotice from '../components/AnimatorNotice';
import PlayerList from '../components/PlayerList';
import ErrorBanner from '../components/ErrorBanner';
import GameEndedScreen from '../components/GameEndedScreen';
import { MAX_PEOPLE, MIN_PEOPLE, canStart } from '../lib/config';
import GameTitle from '../../../hub/GameTitle';

export default function LobbyPage() {
  const { id: sessionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { playerId } = useAuth();

  const players = useGameStore((s) => s.players);
  const isHost = useGameStore((s) => s.isHost);
  const state = useGameStore((s) => s.state);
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
    // Pas de déconnexion au démontage : la connexion continue sur la page de jeu.
  }, [playerId, sessionId, navigate]);

  useEffect(() => {
    if (state?.started && sessionId) {
      navigate(`/blind-test/session/${sessionId}/game`);
    }
  }, [state?.started, sessionId, navigate]);

  function handleStart() {
    if (!sessionId) return;
    socket.emit(BlindTestEvents.START_GAME, { sessionId });
  }

  function handleBecomeAnimator() {
    if (!sessionId) return;
    socket.emit(BlindTestEvents.BECOME_ANIMATOR, { sessionId });
  }

  function handleLeft() {
    connection.leave();
    useGameStore.getState().reset();
    navigate('/blind-test');
  }

  if (gameEnded) {
    return <GameEndedScreen />;
  }

  const animatorId = state?.animatorId ?? null;
  const animator = players.find((p) => p.id === animatorId);
  const isAnimator = animatorId !== null && animatorId === playerId;
  const animatorAway = !!animator && !animator.socketId;
  const startable = canStart(players.length);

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
      <GameTitle game="blind-test">Blind Test</GameTitle>
      <p className="tagline">Salle d'attente</p>

      {sessionId && <InvitePanel gamePath="/blind-test" code={sessionId} />}

      <section className="card">
        <span className="field-label">Présents ({players.length})</span>
        <PlayerList
          players={players}
          currentPlayerId={playerId}
          animatorId={animatorId}
        />
        <p className="hint">
          Blind Test se joue avec un animateur et {MIN_PEOPLE - 1} joueurs au
          moins, {MAX_PEOPLE} personnes au plus.
        </p>
      </section>

      {isAnimator ? (
        <section className="card">
          <span className="field-label">Vous êtes l'animateur</span>
          <p className="hint">
            L'appli ne joue aucune musique et n'affiche aucun titre : vous
            lancez chaque extrait depuis votre propre lecteur. Vous ne buzzez
            pas et vous n'êtes pas dans le classement.
          </p>
          <button
            className="btn btn-primary"
            onClick={handleStart}
            disabled={!startable}
          >
            Lancer la partie
          </button>
          {!startable && (
            <p className="hint">
              Il faut l'animateur et {MIN_PEOPLE - 1} joueurs au moins.
            </p>
          )}
        </section>
      ) : (
        <section className="card">
          <span className="field-label">Animateur</span>
          <p className="hint">
            {animator
              ? `${animator.pseudo} anime la partie et la lancera.`
              : "En attente de l'animateur…"}
          </p>
          {isHost && animatorAway && (
            <>
              <p className="hint">L'animateur est déconnecté.</p>
              <button className="btn btn-secondary" onClick={handleBecomeAnimator}>
                Devenir animateur
              </button>
            </>
          )}
        </section>
      )}

      <div className="lobby-footer">
        {sessionId && (isHost || isAnimator) && (
          <EndGameControl connection={connection} sessionId={sessionId} />
        )}
      </div>
    </main>
  );
}
