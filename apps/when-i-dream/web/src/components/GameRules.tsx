import { useRef } from "react";

/**
 * Le bouton « i » à côté du titre et la fenêtre des règles. Le texte décrit
 * RULES.md et le serveur : à relire quand une règle change.
 */
export function GameRules() {
  const button = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={button}
        type="button"
        className="rules-button"
        aria-label="Règles du jeu"
        aria-haspopup="dialog"
        onClick={() => {
          dialog.current?.showModal();
          closeButton.current?.focus();
        }}
      >
        <span aria-hidden="true">i</span>
      </button>

      <dialog
        ref={dialog}
        className="rules-dialog"
        aria-labelledby="rules-title"
        // Safari ne donne pas le focus au bouton touché : on le rend nous-mêmes.
        onClose={() => button.current?.focus()}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <h2 id="rules-title" className="rules-dialog__title">
          When I Dream
        </h2>
        {/* Focalisable : le texte défile aussi au clavier. */}
        <div className="rules-dialog__body" tabIndex={0} role="region" aria-label="Règles">
          <h3>Le but</h3>
          <p>Le Rêveur devine des mots les yeux masqués&nbsp;; les autres l'aident ou le trompent.</p>
          <h3>Joueurs et matériel</h3>
          <p>
            De 4 à 10 joueurs qui se parlent à voix haute, un téléphone chacun. Le Rêveur met un
            masque, ou ferme les yeux.
          </p>
          <h3>Comment jouer</h3>
          <ol>
            <li>
              Un joueur est le Rêveur. Les autres reçoivent un rôle secret&nbsp;: Fée, Croquemitaine ou
              Marchand de sable.
            </li>
            <li>
              Pendant la nuit (2 minutes, ou la durée choisie par l'hôte en salle d'attente&nbsp;: de 1 à
              3 minutes), les autres voient un mot et donnent à tour de rôle un indice d'un
              seul mot, sans mot de la même famille ni traduction.
            </li>
            <li>
              Le Rêveur propose des réponses. L'arbitre, le même toute la nuit, touche «&nbsp;Le Rêveur a
              trouvé&nbsp;!&nbsp;» (côté Fée), «&nbsp;Mauvaise réponse&nbsp;» ou «&nbsp;Passer le mot&nbsp;» (côté Croquemitaine),
              et un nouveau mot arrive.
            </li>
            <li>Le mot pas encore jugé à la fin du temps ne compte pour personne.</li>
            <li>
              Au réveil, le Rêveur raconte son rêve en citant les mots trouvés&nbsp;; l'arbitre coche.
            </li>
            <li>Les rôles sont révélés, et chacun devient le Rêveur une fois.</li>
          </ol>
          <h3>Qui gagne, et les points</h3>
          <ul>
            <li>Rêveur&nbsp;: 1 point par mot côté Fée, et 2 de plus s'il les cite tous.</li>
            <li>Fée&nbsp;: 1 point par mot côté Fée.</li>
            <li>Croquemitaine&nbsp;: 1 point par mot côté Croquemitaine.</li>
            <li>
              Marchand de sable&nbsp;: s'il y a autant de mots de chaque côté, 1 point par mot côté Fée,
              et 2 de plus. Sinon, rien.
            </li>
            <li>Après la dernière manche, le plus de points gagne, égalité possible.</li>
          </ul>
        </div>
        <div className="rules-dialog__footer">
          <button
            ref={closeButton}
            type="button"
            className="button button--primary"
            onClick={() => dialog.current?.close()}
          >
            Fermer
          </button>
        </div>
      </dialog>
    </>
  );
}
