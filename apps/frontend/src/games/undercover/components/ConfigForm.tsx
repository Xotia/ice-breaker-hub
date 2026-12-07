// Formulaire de config de la partie (lobby, hôte uniquement).
//
// Émet `SET_CONFIG` à chaque changement (pas de bouton « valider » séparé —
// le serveur diffuse `CONFIG_UPDATED` en retour, source de vérité). Validation
// client-side mirroir de la règle serveur (`UndercoverGameService.startRound`) :
// au moins 3 joueurs, et `undercoverCount + (mrWhiteEnabled?1:0) < playerCount`
// (il doit rester au moins 1 civil).

import { UndercoverEvents } from '@undercover/shared';
import { socket } from '../services/socket';
import type { UndercoverConfig } from '../store/gameStore';
import { MIN_PLAYERS, isConfigValid } from '../lib/config';

interface Props {
  sessionId: string;
  config: UndercoverConfig;
  playerCount: number;
}

export default function ConfigForm({ sessionId, config, playerCount }: Props) {
  function emitConfig(next: UndercoverConfig) {
    socket.emit(UndercoverEvents.SET_CONFIG, {
      sessionId,
      undercoverCount: next.undercoverCount,
      mrWhiteEnabled: next.mrWhiteEnabled,
      onlineMode: next.onlineMode,
    });
  }

  function handleUndercoverCountChange(value: string) {
    const parsed = Number.parseInt(value, 10);
    const undercoverCount = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    emitConfig({ ...config, undercoverCount });
  }

  function handleMrWhiteChange(checked: boolean) {
    emitConfig({ ...config, mrWhiteEnabled: checked });
  }

  function handleOnlineModeChange(checked: boolean) {
    emitConfig({ ...config, onlineMode: checked });
  }

  const valid = isConfigValid(config, playerCount);
  const infiltratorCount =
    config.undercoverCount + (config.mrWhiteEnabled ? 1 : 0);

  return (
    <section className="card config-form">
      <span className="field-label">Configuration de la partie</span>

      <label className="field">
        <span>Nombre d'Undercover</span>
        <input
          type="number"
          min={0}
          max={Math.max(playerCount - 1, 0)}
          value={config.undercoverCount}
          onChange={(e) => handleUndercoverCountChange(e.target.value)}
        />
      </label>

      <label className="field field-checkbox">
        <input
          type="checkbox"
          checked={config.mrWhiteEnabled}
          onChange={(e) => handleMrWhiteChange(e.target.checked)}
        />
        <span>Inclure Mr. White</span>
      </label>

      <label className="field field-checkbox">
        <input
          type="checkbox"
          checked={config.onlineMode}
          onChange={(e) => handleOnlineModeChange(e.target.checked)}
        />
        <span>Mode En Ligne</span>
      </label>

      {!valid && (
        <p className="error" role="alert">
          {playerCount < MIN_PLAYERS
            ? `Il faut au moins ${MIN_PLAYERS} joueurs pour démarrer.`
            : `La config actuelle (${infiltratorCount} infiltré${infiltratorCount > 1 ? 's' : ''}) ne laisse aucun civil pour ${playerCount} joueurs.`}
        </p>
      )}
    </section>
  );
}
