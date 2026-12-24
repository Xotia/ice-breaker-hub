import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { GAME_RULES, type RulesGameId } from "./gameRules";

/**
 * Titre d'un jeu et son bouton « i » qui ouvre les règles. La fenêtre est un
 * `<dialog>` modal : la page dessous reste montée (saisie et connexion
 * intactes), et disparaît avec elle si la partie démarre.
 */
export default function GameTitle({
  game,
  children,
}: {
  game: RulesGameId;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const rules = GAME_RULES[game];

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    // Safari ne donne pas le focus au bouton touché : on le rend nous-mêmes.
    const button = buttonRef.current;
    dialog?.showModal();
    closeRef.current?.focus();
    return () => {
      dialog?.close();
      button?.focus();
    };
  }, [open]);

  return (
    <div className="game-title">
      <h1>{children}</h1>
      <button
        ref={buttonRef}
        type="button"
        className="rules-button"
        aria-label="Règles du jeu"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <span aria-hidden="true">i</span>
      </button>

      {open && (
        <dialog
          ref={dialogRef}
          className="rules-dialog"
          aria-labelledby={titleId}
          onCancel={(event) => {
            event.preventDefault();
            setOpen(false);
          }}
          // Fermeture forcée par le navigateur ; l'événement, différé, est
          // ignoré si la fenêtre a été rouverte entre-temps (StrictMode).
          onClose={() => {
            if (!dialogRef.current?.open) setOpen(false);
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <h2 id={titleId} className="rules-title">
            {rules.title}
          </h2>
          {/* Focalisable : le texte défile aussi au clavier. */}
          <div className="rules-body" tabIndex={0} role="region" aria-label="Règles">
            <h3>Le but</h3>
            <p>{rules.goal}</p>
            <h3>Joueurs et matériel</h3>
            <p>{rules.setup}</p>
            <h3>Comment jouer</h3>
            <ol>
              {rules.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <h3>Qui gagne, et les points</h3>
            <ul>
              {rules.scoring.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <div className="rules-footer">
            <button
              ref={closeRef}
              type="button"
              className="btn btn-primary"
              onClick={() => setOpen(false)}
            >
              Fermer
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}
