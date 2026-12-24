// Réglages de l'hôte, lus par tous. Le serveur fait foi : un appui n'est
// affiché qu'à son retour.

import { socket } from "../services/socket";
import type { View } from "../store/gameStore";

export default function Settings({ view, editable }: { view: View; editable: boolean }) {
  function send(categories: string[], replayAfterYes: boolean) {
    socket.emit("set-settings", { categories, replayAfterYes });
  }

  return (
    <>
      <fieldset className="card">
        <legend className="field-label">Catégories</legend>
        {view.availableCategories.map((category) => {
          const checked = view.categories.includes(category.id);
          return (
            <label key={category.id} className="dt-check">
              <input
                type="checkbox"
                checked={checked}
                // La dernière catégorie cochée ne se décoche pas.
                disabled={!editable || (checked && view.categories.length === 1)}
                onChange={() =>
                  send(
                    checked
                      ? view.categories.filter((id) => id !== category.id)
                      : [...view.categories, category.id],
                    view.replayAfterYes,
                  )
                }
              />
              {category.label} ({category.count})
            </label>
          );
        })}
      </fieldset>
      <section className="card">
        <label className="dt-check">
          <input
            type="checkbox"
            checked={view.replayAfterYes}
            disabled={!editable}
            onChange={(e) => send(view.categories, e.target.checked)}
          />
          On rejoue après un oui
        </label>
        <p className="hint" role="status">
          {view.replayAfterYes
            ? "Après un « oui », le même joueur pose une autre question."
            : "Une question par tour, que la réponse soit oui ou non."}
        </p>
      </section>
    </>
  );
}
