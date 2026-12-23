// Page d'accueil Blind Test : créer ou rejoindre une partie.
//
// - « Créer » : POST /sessions puis POST /sessions/:id/players → identité → lobby.
// - « Rejoindre » : vérifie l'existence du code puis POST players → lobby.
// L'identité (playerId, sessionId, pseudo, avatar) est persistée via AuthContext.

import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../hub/AuthContext';
import { codeInputProps, normalizeCode } from '../../../hub/sessionCode';
import BackToHubButton from '../../../hub/BackToHubButton';
import AvatarPicker from '../components/AvatarPicker';
import { AVATARS } from '../lib/avatars';
import { createSession, joinSession, sessionExists } from '../../../hub/sessionApi';
import { useGameStore } from '../store/gameStore';

const PSEUDO_MIN = 2;
const PSEUDO_MAX = 20;
const CODE_LENGTH = 5;

export default function HomePage() {
  const navigate = useNavigate();
  const { setIdentity, pseudo: savedPseudo, avatar: savedAvatar } = useAuth();

  const [pseudo, setPseudo] = useState(savedPseudo);
  const [avatar, setAvatar] = useState(savedAvatar || AVATARS[0]);
  // Code présent dans l'adresse : le joueur arrive par le QR code d'une partie.
  const [searchParams] = useSearchParams();
  const invitedCode = searchParams.get('code')?.toUpperCase() ?? '';
  const [joinCode, setJoinCode] = useState(invitedCode);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Valide le pseudo saisi ; renvoie la version nettoyée ou `null` si invalide. */
  function validatePseudo(): string | null {
    const trimmed = pseudo.trim();
    if (trimmed.length < PSEUDO_MIN || trimmed.length > PSEUDO_MAX) {
      setError(`Le pseudo doit faire entre ${PSEUDO_MIN} et ${PSEUDO_MAX} caractères.`);
      return null;
    }
    return trimmed;
  }

  /** Enregistre l'identité et redirige vers le lobby de la session. */
  function enterLobby(playerId: string, sessionId: string, cleanPseudo: string) {
    // Efface une éventuelle partie précédente, sinon le lobby y renverrait.
    useGameStore.getState().reset();
    setIdentity(playerId, sessionId, cleanPseudo, avatar);
    navigate(`/blind-test/session/${sessionId}/lobby`);
  }

  async function handleCreate() {
    const cleanPseudo = validatePseudo();
    if (!cleanPseudo) return;

    setBusy(true);
    setError(null);
    try {
      const sessionId = await createSession();
      const { playerId } = await joinSession(sessionId, cleanPseudo, avatar);
      enterLobby(playerId, sessionId, cleanPseudo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inattendue.');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin() {
    const cleanPseudo = validatePseudo();
    if (!cleanPseudo) return;

    const code = normalizeCode(joinCode);
    if (code.length !== CODE_LENGTH) {
      setError(`Le code de la partie doit faire ${CODE_LENGTH} caractères.`);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      if (!(await sessionExists(code))) {
        setError("Cette partie n'existe pas. Vérifiez le code.");
        return;
      }
      const { playerId } = await joinSession(code, cleanPseudo, avatar);
      enterLobby(playerId, code, cleanPseudo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inattendue.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page bt-page">
      <BackToHubButton />

      <h1>Blind Test</h1>
      <p className="tagline">Un animateur lance les extraits depuis son lecteur de musique ; le premier à buzzer répond.</p>

      <section className="card">
        <label className="field">
          <span>Votre pseudo</span>
          <input
            type="text"
            value={pseudo}
            maxLength={PSEUDO_MAX}
            placeholder="Ex : Sherlock"
            onChange={(e) => setPseudo(e.target.value)}
            disabled={busy}
          />
        </label>

        <div className="field">
          <span>Votre avatar</span>
          <AvatarPicker value={avatar} onChange={setAvatar} />
        </div>
      </section>

      {error && <p className="error" role="alert">{error}</p>}

      <section className="card">
        {!invitedCode && (
          <>
            <button className="btn btn-primary" onClick={handleCreate} disabled={busy}>
              Créer une partie
            </button>
            <p className="hint">
              Celui qui crée la partie en est l'animateur : il lance les
              extraits depuis son lecteur de musique et ne joue pas.
            </p>

            <div className="divider">ou</div>
          </>
        )}

        <label className="field">
          <span>Rejoindre avec un code</span>
          <input
            type="text"
            value={joinCode}
            {...codeInputProps}
            placeholder="Code à 5 caractères"
            onChange={(e) => setJoinCode(e.target.value)}
            disabled={busy}
          />
        </label>
        <button className={invitedCode ? 'btn btn-primary' : 'btn'} onClick={handleJoin} disabled={busy}>
          Rejoindre
        </button>
      </section>
    </main>
  );
}
