// Chrono du vote, en salle d'attente : l'hôte le règle, les autres le voient.
// Le serveur contrôle la valeur et la diffuse (`config-updated`).

import { RANK_KING_CHRONO_SECONDS, RankKingEvents } from '@rank-king/shared';
import { socket } from '../services/socket';

interface Props {
  seconds: number | null;
  isHost: boolean;
}

export default function TimerSetting({ seconds, isHost }: Props) {
  if (!isHost) {
    return (
      <section className="card">
        <span className="field-label">Chrono du vote</span>
        <p>{seconds ? `${seconds} secondes` : 'Sans chrono'}</p>
      </section>
    );
  }

  return (
    <section className="card config-form">
      <label className="field">
        <span className="field-label">Chrono du vote</span>
        <select
          value={seconds ?? ''}
          onChange={(e) =>
            socket.emit(RankKingEvents.SET_CONFIG, {
              voteSeconds: e.target.value ? Number(e.target.value) : null,
            })
          }
        >
          <option value="">Sans chrono</option>
          {RANK_KING_CHRONO_SECONDS.map((choice) => (
            <option key={choice} value={choice}>
              {choice} secondes
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
