import { useState } from "react";
import ConfirmDialog from "./ConfirmDialog";
import type { GameConnection } from "./gameConnection";

// Noms d'événements communs aux jeux en réseau (décision 0002).
const LEAVE_EVENT = "leave-game";
const END_EVENT = "end-game";
const LEAVE_ACK_TIMEOUT_MS = 2500;

interface GameExitControlsProps {
  connection: GameConnection;
  sessionId: string;
  isHost: boolean;
  /**
   * Appelé une fois le départ enregistré par le serveur, ou si le joueur choisit
   * « Quitter quand même » : la page vide son état et revient à l'accueil du jeu.
   */
  onLeft: () => void;
}

type Pending = "leave" | "end" | "leave-failed" | null;

interface LeaveAck {
  ok?: boolean;
}

/**
 * « Quitter la partie » pour tous, « Fin de la partie » pour l'hôte, chacun
 * après confirmation. La fin n'a pas de suite locale : le serveur diffuse le
 * classement final à tout le monde.
 */
export default function GameExitControls({
  connection,
  sessionId,
  isHost,
  onLeft,
}: GameExitControlsProps) {
  const [pending, setPending] = useState<Pending>(null);

  function confirmLeave() {
    setPending(null);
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
          setPending("leave-failed");
        }
      });
  }

  function confirmEnd() {
    setPending(null);
    connection.socket.emit(END_EVENT, { sessionId });
  }

  return (
    <div className="exit-controls">
      {isHost && (
        <button
          type="button"
          className="btn btn-danger exit-btn"
          onClick={() => setPending("end")}
        >
          Fin de la partie
        </button>
      )}
      <button
        type="button"
        className="btn btn-ghost exit-btn"
        onClick={() => setPending("leave")}
      >
        Quitter la partie
      </button>

      {pending === "leave" && (
        <ConfirmDialog
          title="Quitter la partie ?"
          message="Vous serez retiré de la liste des joueurs et vous ne recevrez plus de rôle. Une manche en cours continue sans vous."
          confirmLabel="Oui, quitter"
          onConfirm={confirmLeave}
          onCancel={() => setPending(null)}
        />
      )}
      {pending === "leave-failed" && (
        <ConfirmDialog
          title="Départ non confirmé"
          message="Le serveur n'a pas confirmé votre départ. Vous pouvez réessayer, ou quitter quand même : vous resterez alors dans la liste des joueurs, comme après une simple coupure."
          confirmLabel="Réessayer"
          cancelLabel="Rester"
          extraLabel="Quitter quand même"
          onConfirm={confirmLeave}
          onExtra={() => {
            setPending(null);
            onLeft();
          }}
          onCancel={() => setPending(null)}
        />
      )}
      {pending === "end" && (
        <ConfirmDialog
          title="Terminer la partie pour tout le monde ?"
          message="Tous les joueurs verront le classement final. La manche en cours est annulée, sans points."
          confirmLabel="Oui, terminer"
          onConfirm={confirmEnd}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  );
}
