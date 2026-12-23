import { useState } from "react";
import ConfirmDialog from "./ConfirmDialog";

/** Prévient les jeux sur un seul appareil : rien n'est gardé après le départ. */
export const LOST_GAME_MESSAGE = "La partie en cours sera perdue.";

interface ExitDoorProps {
  /** Ce qui arrive si le joueur confirme. */
  message: string;
  onQuit: () => void;
}

/**
 * La petite porte « Quitter la partie » : même dessin et même place (en haut à
 * droite) dans tous les jeux, et toujours une confirmation. Elle se pose en
 * premier élément de la page, avec le même rang dans tous les états de l'écran,
 * pour qu'une question ouverte survive à un changement de phase.
 */
export default function ExitDoor({ message, onQuit }: ExitDoorProps) {
  const [asking, setAsking] = useState(false);

  return (
    <>
      <button
        type="button"
        className="exit-door"
        aria-label="Quitter la partie"
        onClick={() => setAsking(true)}
        data-testid="exit-door"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M5 21V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v17M3 21h15M12 12h.01M18 8l3 3-3 3M21 11h-5" />
        </svg>
      </button>

      {asking && (
        <ConfirmDialog
          title="Êtes-vous sûr de vouloir quitter ?"
          message={message}
          confirmLabel="Oui"
          cancelLabel="Non"
          confirmFirst
          onConfirm={() => {
            setAsking(false);
            onQuit();
          }}
          onCancel={() => setAsking(false)}
        />
      )}
    </>
  );
}
