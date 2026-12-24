import type { View } from "../store/gameStore";
import Scores from "./Scores";

export default function EndedScreen({ view, onLeave }: { view: View; onLeave: () => void }) {
  return (
    <main className="page">
      <h1>Fin de la partie</h1>
      <Scores view={view} title="Classement final" />
      <button type="button" className="btn btn-primary" onClick={onLeave}>
        Retour à l'accueil
      </button>
    </main>
  );
}
