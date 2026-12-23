import { useSyncExternalStore } from "react";
import type { GameConnection } from "./gameConnection";

/**
 * Couvre l'écran tant que le joueur n'a pas rejoint sa partie : un appui
 * pendant une coupure serait perdu. Le message n'apparaît qu'après un court
 * délai (CSS), pour ne pas clignoter à chaque changement de page. Si le serveur
 * a refusé la jointure, il dit pourquoi à la place.
 */
export default function ConnectionOverlay({
  connection,
}: {
  connection: GameConnection;
}) {
  const ready = useSyncExternalStore(connection.subscribe, connection.isReady);
  const refusal = useSyncExternalStore(connection.subscribe, connection.refusal);
  if (ready) return null;
  return (
    <div className="connection-overlay" role="status">
      <div>
        <p>{refusal ?? "Connexion à la partie…"}</p>
        {/* Lien simple : recharge l'appli, seule issue si la partie n'existe plus. */}
        <a className="btn btn-ghost" href="/">
          Revenir à l'accueil
        </a>
      </div>
    </div>
  );
}
