import { useState } from "react";
import { MAX_NAME_LENGTH } from "@when-i-dream/shared";

interface HomeScreenProps {
  error: string | null;
  onCreate: (name: string) => void;
  onJoin: (code: string, name: string) => void;
}

export function HomeScreen({ error, onCreate, onJoin }: HomeScreenProps) {
  const [name, setName] = useState("");
  // Code présent dans l'adresse : le joueur arrive par le lien ou le QR code d'une partie.
  const [invitedCode] = useState(
    () => new URLSearchParams(window.location.search).get("code")?.toUpperCase() ?? "",
  );
  const [code, setCode] = useState(invitedCode);
  const [showJoinField, setShowJoinField] = useState(invitedCode !== "");

  const trimmedName = name.trim();
  // La valeur du champ reste telle que tapée (la réécrire casse la composition des
  // claviers Android) : elle n'est normalisée qu'ici.
  const joinCode = code.replace(/\s+/g, "").toUpperCase();
  const canSubmit = trimmedName.length > 0;

  return (
    <div className="home">
      <label className="home__field">
        <span>Pseudo</span>
        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Votre pseudo"
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          data-testid="home-name-input"
        />
      </label>

      {error && (
        <p className="home__error" role="alert" data-testid="home-error">
          {error}
        </p>
      )}

      <div className="home__actions">
        <button
          type="button"
          className="button button--primary"
          disabled={!canSubmit}
          onClick={() => onCreate(trimmedName)}
          data-testid="home-create-button"
        >
          Créer une partie
        </button>

        <button
          type="button"
          className="button"
          onClick={() => setShowJoinField((current) => !current)}
          data-testid="home-toggle-join-button"
        >
          Rejoindre une partie
        </button>

        {showJoinField && (
          <div className="home__join">
            <label className="home__field">
              <span>Code de la partie</span>
              <input
                type="text"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="Ex : AB3CD"
                className="home__code"
                autoCapitalize="characters"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                data-testid="home-join-code-input"
              />
            </label>
            <button
              type="button"
              className="button button--primary"
              disabled={!canSubmit || joinCode.length === 0}
              onClick={() => onJoin(joinCode, trimmedName)}
              data-testid="home-join-button"
            >
              Rejoindre
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
