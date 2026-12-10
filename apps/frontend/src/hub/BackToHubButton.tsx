import { useNavigate } from "react-router-dom";

/** Libellé commun à tous les jeux (règle de `docs/NOUVEAU_JEU.md`). */
export const BACK_TO_HUB_LABEL = "← Retour aux jeux";

/**
 * Bouton de retour au choix des jeux, en tête de l'écran d'entrée de chaque jeu
 * (pseudo, création, jonction) : même libellé et même place partout. Il mène
 * toujours à `/`, y compris quand le joueur arrive par un lien d'invitation et
 * n'a donc pas d'historique à remonter.
 */
export default function BackToHubButton() {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      className="btn btn-back-hub"
      onClick={() => navigate("/")}
    >
      {BACK_TO_HUB_LABEL}
    </button>
  );
}
