// Chrono de discussion, en salle d'attente : l'hôte le règle, les autres le
// voient. Le serveur contrôle la valeur et la diffuse (`config-updated`).

import { SPYFALL_CHRONO_MINUTES, SpyfallEvents } from '@spyfall/shared';
import { socket } from '../services/socket';

interface Props {
  minutes: number | null;
  isHost: boolean;
}

export default function TimerSetting({ minutes, isHost }: Props) {
  if (!isHost) {
    return (
      <section className="card">
        <span className="field-label">Chrono de discussion</span>
        <p>{minutes ? `${minutes} minutes` : 'Sans chrono'}</p>
      </section>
    );
  }

  return (
    <section className="card config-form">
      <label className="field">
        <span className="field-label">Chrono de discussion</span>
        <select
          value={minutes ?? ''}
          onChange={(e) =>
            socket.emit(SpyfallEvents.SET_CONFIG, {
              discussionMinutes: e.target.value ? Number(e.target.value) : null,
            })
          }
        >
          <option value="">Sans chrono</option>
          {SPYFALL_CHRONO_MINUTES.map((choice) => (
            <option key={choice} value={choice}>
              {choice} minutes
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
