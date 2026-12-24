import { useState } from "react";
import ConfirmDialog from "./ConfirmDialog";
import ExitDoor from "./ExitDoor";
import type { GameConnection } from "./gameConnection";

// Noms d'événements communs aux jeux en réseau (décision 0002).
const LEAVE_EVENT = "leave-game";
const END_EVENT = "end-game";
const LEAVE_ACK_TIMEOUT_MS = 2500;

interface LeaveGameDoorProps {
  connection: GameConnection;
  sessionId: string;
  /**
   * Appelé une fois le départ enregistré par le serveur, ou si le joueur choisit
   * « Quitter quand même » : la page vide son état et revient à l'accueil du jeu.
   */
  onLeft: () => void;
}

interface LeaveAck {
  ok?: boolean;
}

/** La porte des jeux en réseau : prévient le serveur avant de sortir. */
export function LeaveGameDoor({ connection, sessionId, onLeft }: LeaveGameDoorProps) {
  const [failed, setFailed] = useState(false);

  function leave() {
    setFailed(false);
    // Le joueur n'est sorti que si le serveur l'a confirmé. Sinon (refus ou
    // pas de réponse), il le sait et choisit : réessayer, ou « Quitter quand
    // même », qui coupe seulement sa connexion (il reste inscrit, comme après
    // une coupure).
    connection.socket
      .timeout(LEAVE_ACK_TIMEOUT_MS)
      .emit(LEAVE_EVENT, { sessionId }, (error: unknown, ack?: LeaveAck) => {
        if (!error && ack?.ok) {
          onLeft();
        } else {
          setFailed(true);
        }
      });
  }

  return (
    <>
      <ExitDoor
        message="Vous serez retiré de la liste des joueurs et vous ne recevrez plus de rôle. Une manche en cours continue sans vous."
        onQuit={leave}
      />
      {failed && (
        <ConfirmDialog
          title="Départ non confirmé"
          message="Le serveur n'a pas confirmé votre départ. Vous pouvez réessayer, ou quitter quand même : vous resterez alors dans la liste des joueurs, comme après une simple coupure."
          confirmLabel="Réessayer"
          cancelLabel="Rester"
          extraLabel="Quitter quand même"
          onConfirm={leave}
          onExtra={() => {
            setFailed(false);
            onLeft();
          }}
          onCancel={() => setFailed(false)}
        />
      )}
    </>
  );
}

/**
 * « Fin de la partie », réservé à l'hôte, après confirmation. Pas de suite
 * locale : le serveur diffuse le classement final à tout le monde.
 */
export function EndGameControl({
  connection,
  sessionId,
  message = "Tous les joueurs verront le classement final. La manche en cours est annulée, sans points.",
}: {
  connection: GameConnection;
  sessionId: string;
  message?: string;
}) {
  const [asking, setAsking] = useState(false);

  return (
    <div className="exit-controls">
      <button type="button" className="btn btn-danger exit-btn" onClick={() => setAsking(true)}>
        Fin de la partie
      </button>
      {asking && (
        <ConfirmDialog
          title="Terminer la partie pour tout le monde ?"
          message={message}
          confirmLabel="Oui, terminer"
          onConfirm={() => {
            setAsking(false);
            connection.socket.emit(END_EVENT, { sessionId });
          }}
          onCancel={() => setAsking(false)}
        />
      )}
    </div>
  );
}
