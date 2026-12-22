// Commandes de l'animateur pour l'extrait en cours. Chaque action porte le
// numéro de l'extrait : une action tardive est ignorée par le serveur.

import {
  BlindTestEvents,
  BlindTestPhase,
  type IBlindTestExtract,
  type IPlayer,
} from '@blind-test/shared';
import { socket } from '../services/socket';
import { endedText } from '../lib/buzzerView';

interface Props {
  extract: IBlindTestExtract;
  players: IPlayer[];
}

export default function AnimatorPanel({ extract, players }: Props) {
  const pseudoOf = (id: string | null) =>
    players.find((p) => p.id === id)?.pseudo ?? 'un joueur';
  const send = (event: BlindTestEvents) =>
    socket.emit(event, { extractNumber: extract.number });
  const blocked = extract.blocked.map(pseudoOf);

  return (
    <section className="card" data-testid="animator-panel">
      <span className="field-label">Vous êtes l'animateur</span>
      <p className="hint">
        Lancez l'extrait depuis votre propre lecteur de musique : l'appli ne
        joue rien et n'affiche aucun titre.
      </p>

      {extract.phase === BlindTestPhase.CLOSED && (
        <>
          <p role="status">Buzzers fermés.</p>
          <button
            className="btn btn-primary btn-large"
            onClick={() => send(BlindTestEvents.OPEN_BUZZERS)}
          >
            Ouvrir les buzzers
          </button>
        </>
      )}

      {extract.phase === BlindTestPhase.OPEN && (
        <p role="status" className="bt-status">
          Buzzers ouverts : en attente d'un buzz.
        </p>
      )}

      {extract.phase === BlindTestPhase.BUZZED && (
        <>
          <p role="status" className="bt-status" data-testid="buzzed-by">
            {pseudoOf(extract.buzzedBy)} a buzzé.
          </p>
          <div className="bt-judge">
            <button
              className="btn btn-success btn-large"
              onClick={() => send(BlindTestEvents.MARK_CORRECT)}
            >
              Bonne réponse
            </button>
            <button
              className="btn btn-danger btn-large"
              onClick={() => send(BlindTestEvents.MARK_WRONG)}
            >
              Mauvaise réponse
            </button>
          </div>
          <p className="hint">
            Bonne réponse : 1 point et l'extrait se termine. Mauvaise réponse :
            ce joueur est bloqué pour cet extrait et les buzzers rouvrent.
          </p>
        </>
      )}

      {extract.phase === BlindTestPhase.ENDED && (
        <>
          <p role="status" className="bt-status" data-testid="extract-result">
            {endedText(extract, pseudoOf)}
          </p>
          <button
            className="btn btn-primary btn-large"
            onClick={() => send(BlindTestEvents.NEXT_EXTRACT)}
          >
            Extrait suivant
          </button>
        </>
      )}

      {blocked.length > 0 && extract.phase !== BlindTestPhase.ENDED && (
        <p className="hint">Bloqués pour cet extrait : {blocked.join(', ')}.</p>
      )}

      {extract.phase !== BlindTestPhase.ENDED && (
        <button
          className="btn btn-ghost"
          onClick={() => send(BlindTestEvents.SKIP_EXTRACT)}
        >
          Passer l'extrait
        </button>
      )}
    </section>
  );
}
