import { useRef } from "react";

/** La petite porte en haut de l'écran : quitter demande toujours confirmation. */
export function ExitDoor({ onQuit }: { onQuit: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button
        type="button"
        className="exit-door"
        aria-label="Quitter la partie"
        onClick={() => dialog.current?.showModal()}
        data-testid="exit-door"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M5 21V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v17M3 21h15M12 12h.01M18 8l3 3-3 3M21 11h-5" />
        </svg>
      </button>

      <dialog ref={dialog} className="exit-dialog" aria-labelledby="exit-question">
        <p id="exit-question">Êtes-vous sûr de vouloir quitter ?</p>
        <div className="exit-dialog__actions">
          <button
            type="button"
            className="button button--primary"
            onClick={() => {
              dialog.current?.close();
              onQuit();
            }}
          >
            Oui
          </button>
          <button type="button" className="button" onClick={() => dialog.current?.close()}>
            Non
          </button>
        </div>
      </dialog>
    </>
  );
}
