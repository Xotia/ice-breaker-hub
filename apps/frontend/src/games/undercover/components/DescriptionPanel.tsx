// Phase DESCRIPTION : feed des descriptions soumises ce tour (dans l'ordre de
// `turnOrder`, joueurs éliminés ignorés) + saisie pour le describer courant.
//
// Le describer courant est dérivé côté client (voir `lib/turn.ts`, mirroir de
// `getCurrentDescriber` côté serveur) à partir de `turnOrder`, des éliminations
// accumulées et des descriptions déjà reçues pour ce tour — dérivation valable
// pour un client resté connecté ; voir le store pour la limite en cas de
// rechargement en cours de manche (note de livraison).

import { useState } from 'react';
import { UndercoverEvents, type IPlayer } from '@undercover/shared';
import { socket } from '../services/socket';
import { getCurrentDescriber } from '../lib/turn';
import type { IUndercoverDescription } from '@undercover/shared';

interface Props {
  players: IPlayer[];
  currentPlayerId: string;
  roundId: string;
  turnNumber: number;
  turnOrder: readonly string[];
  descriptions: IUndercoverDescription[];
  eliminatedPlayerIds: readonly string[];
  isEliminated: boolean;
  onlineMode: boolean;
  isHost: boolean;
}

export default function DescriptionPanel({
  players,
  currentPlayerId,
  roundId,
  turnNumber,
  turnOrder,
  descriptions,
  eliminatedPlayerIds,
  isEliminated,
  onlineMode,
  isHost,
}: Props) {
  const [text, setText] = useState('');

  const eliminatedSet = new Set(eliminatedPlayerIds);
  const describedSet = new Set(descriptions.map((d) => d.playerId));
  const currentDescriberId = getCurrentDescriber(
    turnOrder,
    eliminatedSet,
    describedSet,
  );
  const isMyTurn = !isEliminated && currentDescriberId === currentPlayerId;

  const playerName = (id: string) =>
    players.find((p) => p.id === id)?.pseudo ?? 'Joueur inconnu';
  const playerAvatar = (id: string) =>
    players.find((p) => p.id === id)?.avatar || '🙂';

  function handleSubmit() {
    const trimmed = text.trim();
    if (!trimmed) return;
    socket.emit(UndercoverEvents.SUBMIT_DESCRIPTION, {
      roundId,
      turnNumber,
      text: trimmed,
    });
    setText('');
  }

  function handleSkipToVote() {
    socket.emit(UndercoverEvents.SKIP_TO_VOTE, { roundId });
  }

  return (
    <section className="card description-panel">
      <h2 className="vote-title">Tour {turnNumber} — Descriptions</h2>

      {onlineMode === false ? (
        <ul className="player-list">
          {turnOrder
            .filter((id) => !eliminatedSet.has(id))
            .map((id) => (
              <li key={id} className="player-item">
                <span className="player-avatar" aria-hidden="true">
                  {playerAvatar(id)}
                </span>
                <span className="player-pseudo">{playerName(id)}</span>
              </li>
            ))}
        </ul>
      ) : (
        <ul className="player-list">
          {turnOrder
            .filter((id) => !eliminatedSet.has(id))
            .map((id) => {
              const description = descriptions.find((d) => d.playerId === id);
              return (
                <li key={id} className="player-item">
                  <span className="player-avatar" aria-hidden="true">
                    {playerAvatar(id)}
                  </span>
                  <span className="player-pseudo">{playerName(id)}</span>
                  <span className="description-text">
                    {description
                      ? description.text
                      : id === currentDescriberId
                        ? '… en train de décrire'
                        : 'en attente'}
                  </span>
                </li>
              );
            })}
        </ul>
      )}

      {onlineMode === false ? (
        isEliminated ? (
          <p className="hint">Vous êtes éliminé : observez la partie.</p>
        ) : (
          <>
            <p className="hint">
              Décrivez votre mot à voix haute, dans l'ordre ci-dessus.
            </p>
            {isHost && (
              <button className="btn btn-primary" onClick={handleSkipToVote}>
                Passer au vote
              </button>
            )}
          </>
        )
      ) : isEliminated ? (
        <p className="hint">Vous êtes éliminé : observez la partie.</p>
      ) : isMyTurn ? (
        <div className="field-row">
          <input
            type="text"
            value={text}
            placeholder="Votre description…"
            maxLength={200}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
          />
          <button className="btn btn-primary" onClick={handleSubmit}>
            Envoyer
          </button>
        </div>
      ) : (
        <p className="hint">
          En attente de {currentDescriberId ? playerName(currentDescriberId) : '…'}…
        </p>
      )}
    </section>
  );
}
