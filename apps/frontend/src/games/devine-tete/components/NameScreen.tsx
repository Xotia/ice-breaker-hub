// La manche vue par un joueur : son nom en grand, à montrer aux autres. Le nom
// n'apparaît qu'après un décompte, le temps de retourner le téléphone. À monter
// avec `key={view.round}`.

import { useEffect, useState } from "react";
import ConfirmDialog from "../../../hub/ConfirmDialog";
import FitWord from "../../qui-suis-je/components/FitWord";
import { socket } from "../services/socket";
import type { View } from "../store/gameStore";

export const HIDE_SECONDS = 5;

export default function NameScreen({ view }: { view: View }) {
  const me = view.me!;
  const [hidden, setHidden] = useState(me.rank === null ? HIDE_SECONDS : 0);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (hidden === 0) return;
    const timer = setTimeout(() => setHidden(hidden - 1), 1000);
    return () => clearTimeout(timer);
  }, [hidden]);

  if (hidden > 0) {
    return (
      <section className="dt-countdown">
        <p>Posez le téléphone devant vous, écran vers les autres. Ne regardez pas.</p>
        <strong aria-hidden="true">{hidden}</strong>
      </section>
    );
  }

  return (
    <section className="dt-name">
      <FitWord text={me.name} />
      {me.rank === null ? (
        <button type="button" className="btn btn-success btn-large" onClick={() => setAsking(true)}>
          J'ai trouvé
        </button>
      ) : (
        <p className="dt-found" role="status">
          Trouvé, {me.rank === 1 ? "1er" : `${me.rank}e`} : {me.points} point
          {me.points > 1 ? "s" : ""}
        </p>
      )}
      {asking && me.rank === null && (
        <ConfirmDialog
          title="Vous avez trouvé ?"
          message="Les autres doivent l'avoir confirmé à voix haute."
          confirmLabel="Oui, j'ai trouvé"
          cancelLabel="Non"
          onConfirm={() => {
            setAsking(false);
            socket.emit("found", { round: view.round });
          }}
          onCancel={() => setAsking(false)}
        />
      )}
    </section>
  );
}
