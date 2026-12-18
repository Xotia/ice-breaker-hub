// Nombre de manches (lobby, hôte uniquement). Émet `SET_CONFIG` à chaque
// changement ; le serveur répond par `CONFIG_UPDATED`, source de vérité.

import { RankKingEvents } from '@rank-king/shared';
import { socket } from '../services/socket';
import type { RankKingConfig } from '../store/gameStore';
import { MAX_ROUNDS, defaultRoundCount } from '../lib/config';

interface Props {
  sessionId: string;
  config: RankKingConfig;
  playerCount: number;
}

export default function ConfigForm({ sessionId, config, playerCount }: Props) {
  function handleChange(value: string) {
    socket.emit(RankKingEvents.SET_CONFIG, {
      sessionId,
      roundsSetting: value === 'auto' ? null : Number.parseInt(value, 10),
    });
  }

  const rounds = Array.from({ length: MAX_ROUNDS }, (_, i) => i + 1);

  return (
    <section className="card config-form">
      <span className="field-label">Configuration de la partie</span>
      <label className="field">
        <span>Nombre de manches</span>
        <select
          value={config.roundsSetting === null ? 'auto' : String(config.roundsSetting)}
          onChange={(e) => handleChange(e.target.value)}
        >
          <option value="auto">
            Automatique ({defaultRoundCount(Math.max(playerCount, 1))})
          </option>
          {rounds.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <p className="hint">
        Chaque manche, un joueur est le Roi. Automatique : un tour de table, 6
        manches au plus.
      </p>
    </section>
  );
}
