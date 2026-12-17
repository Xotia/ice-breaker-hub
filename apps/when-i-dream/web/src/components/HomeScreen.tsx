import { useState } from "react";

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
          maxLength={20}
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
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                placeholder="Ex : AB3CD"
                maxLength={6}
                autoComplete="off"
                data-testid="home-join-code-input"
              />
            </label>
            <button
              type="button"
              className="button button--primary"
              disabled={!canSubmit || code.trim().length === 0}
              onClick={() => onJoin(code.trim(), trimmedName)}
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
