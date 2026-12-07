// Dashboard interne des questions signalées "Tout Pile" (localStorage, voir lib/flags.ts).
// Pas de service externe : copie presse-papier pour faciliter le partage manuel.

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { clearFlags, getFlags, removeFlag, type QuestionFlag } from "../lib/flags";

function formatFlag(flag: QuestionFlag): string {
  const date = new Date(flag.timestamp).toLocaleString("fr-FR");
  return [
    `Question : ${flag.questionText}`,
    `Réponse attendue : ${flag.answer}`,
    `Signalé le : ${date}`,
    flag.note ? `Note : ${flag.note}` : null,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

export default function FlagsPage() {
  const navigate = useNavigate();
  const [flags, setFlags] = useState<QuestionFlag[]>(() => getFlags());
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  function refresh() {
    setFlags(getFlags());
  }

  async function handleCopy(index: number) {
    const flag = flags[index];
    if (!flag) return;
    try {
      await navigator.clipboard.writeText(formatFlag(flag));
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 1500);
    } catch {
      // Presse-papier indisponible (permissions navigateur) : on ignore silencieusement.
    }
  }

  async function handleCopyAll() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(flags, null, 2));
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1500);
    } catch {
      // Presse-papier indisponible.
    }
  }

  function handleRemove(index: number) {
    removeFlag(index);
    refresh();
  }

  function handleClearAll() {
    if (!confirm("Supprimer toutes les questions signalées ?")) return;
    clearFlags();
    refresh();
  }

  return (
    <main className="page">
      <button className="btn btn-ghost btn-back-hub" onClick={() => navigate("/tout-pile")}>
        ← Retour
      </button>

      <h1>🚩 Questions signalées</h1>

      {flags.length === 0 ? (
        <p className="hint">Aucune question signalée pour l'instant.</p>
      ) : (
        <>
          <div className="btn-group">
            <button className="btn btn-secondary" onClick={handleCopyAll}>
              {copiedAll ? "Copié !" : "Copier tout (JSON)"}
            </button>
            <button className="btn btn-danger" onClick={handleClearAll}>
              Tout effacer
            </button>
          </div>

          <ul className="tp-flag-list">
            {flags.map((flag, index) => (
              <li className="card tp-flag-item" key={`${flag.questionId}-${flag.timestamp}`}>
                <p>
                  <strong>{flag.questionText}</strong>
                </p>
                <p>Réponse attendue : {flag.answer}</p>
                <p className="hint">{new Date(flag.timestamp).toLocaleString("fr-FR")}</p>
                {flag.note && <p>Note : {flag.note}</p>}
                <div className="btn-group">
                  <button className="btn btn-secondary" onClick={() => handleCopy(index)}>
                    {copiedIndex === index ? "Copié !" : "Copier"}
                  </button>
                  <button className="btn btn-danger" onClick={() => handleRemove(index)}>
                    Supprimer
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
