// Révélation de fin de manche (phase ROUND_RESULTS) : les deux mots, tous les
// rôles et le vainqueur.

import type { IPlayer, IUndercoverRole } from '@undercover/shared';
import type { RevealedRound } from '../store/gameStore';
import MrWhiteGuessMessage from './MrWhiteGuessMessage';

interface Props {
  round: RevealedRound;
  roles: IUndercoverRole[];
  players: IPlayer[];
  winner: 'CIVILIANS' | 'INFILTRATORS' | null;
}

const ROLE_LABELS: Record<IUndercoverRole['role'], string> = {
  CIVILIAN: '🟢 Civil',
  UNDERCOVER: '🕵️ Undercover',
  MRWHITE: '❓ Mr. White',
};

export default function RoundReveal({ round, roles, players, winner }: Props) {
  const playerName = (id: string) =>
    players.find((p) => p.id === id)?.pseudo ?? 'Joueur inconnu';
  const playerAvatar = (id: string) =>
    players.find((p) => p.id === id)?.avatar || '🙂';

  return (
    <section className="card round-reveal">
      <h2 className="vote-title">Fin de la manche {round.roundNumber}</h2>

      {winner && (
        <p className={winner === 'CIVILIANS' ? 'vote-result-win' : 'vote-result-lose'}>
          {winner === 'CIVILIANS'
            ? '🏆 Les Civils gagnent !'
            : '🏆 Les Infiltrés gagnent !'}
        </p>
      )}

      <MrWhiteGuessMessage guess={round.mrWhiteGuess} />

      <div className="role-field">
        <span className="field-label">Mot des civils</span>
        <p className="role-location">{round.civilianWord}</p>
      </div>

      <div className="role-field">
        <span className="field-label">Mot des Undercover</span>
        <p className="role-location">{round.undercoverWord}</p>
      </div>

      <div className="role-field">
        <span className="field-label">Rôles de la manche</span>
        <ul className="player-list">
          {roles.map((r) => (
            <li key={r.playerId} className="player-item">
              <span className="player-avatar" aria-hidden="true">
                {playerAvatar(r.playerId)}
              </span>
              <span className="player-pseudo">{playerName(r.playerId)}</span>
              <span className="role-badge">{ROLE_LABELS[r.role]}</span>
              {r.eliminated && (
                <span className="player-badge player-badge-eliminated">
                  Éliminé
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
