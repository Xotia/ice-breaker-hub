// Révélation de fin de manche (phase ROUND_RESULTS).
//
// Affiche tout ce qui était masqué pendant la partie :
// - le lieu mystère de la manche ;
// - qui était l'imposteur ;
// - qui le vote a désigné ;
// - le résultat de sa devinette, s'il a été désigné ;
// - le récapitulatif des points marqués sur cette manche ;
// - la liste complète des joueurs avec leur rôle.
//
// Les points de la manche sont recalculés à partir des données révélées (rôles,
// accusé, devinette) : le backend reste la source de vérité sur le cumul (Scoreboard),
// ce récap n'est qu'un rappel lisible des règles appliquées.

import type { IPlayer, ISpyfallRole, ISpyfallRound } from '@spyfall/shared';
import type { VoteResult } from '../store/gameStore';

interface Props {
  round: ISpyfallRound;
  roles: ISpyfallRole[];
  players: IPlayer[];
  voteResult: VoteResult | null;
}

export default function RoundReveal({ round, roles, players, voteResult }: Props) {
  const playerName = (id: string) =>
    players.find((p) => p.id === id)?.pseudo ?? 'Joueur inconnu';
  const playerAvatar = (id: string) =>
    players.find((p) => p.id === id)?.avatar || '🙂';

  const imposters = roles.filter((r) => r.isImposter);

  // L'accusé était-il l'imposteur ? On privilégie le rôle révélé (source serveur),
  // avec repli sur le drapeau `voteResult` reçu au moment de la résolution.
  const accusedRole = roles.find((r) => r.playerId === round.accusedPlayerId);
  const imposterDetected = accusedRole
    ? accusedRole.isImposter
    : (voteResult?.wasImposter ?? false);

  const bonusAttempted = round.guessedLocation !== null;
  const bonusCorrect =
    bonusAttempted && round.guessedLocation === round.location;

  // Règle « jusqu'à trouver l'imposteur » : non démasqué en fin de manche, il
  // est resté seul avec un innocent.
  const lastTwo = round.rule === 'until-found' && !imposterDetected;

  return (
    <section className="card round-reveal">
      <h2 className="vote-title">Fin de la manche {round.roundNumber}</h2>

      {round.cancelled && (
        <p className="hint">
          L'imposteur a quitté la partie : manche annulée, sans points.
        </p>
      )}

      <div className="role-field">
        <span className="field-label">Le lieu mystère était</span>
        <p className="role-location">{round.location}</p>
      </div>

      <div className="role-field">
        <span className="field-label">
          {imposters.length > 1 ? 'Les imposteurs étaient' : "L'imposteur était"}
        </span>
        {imposters.map((r) => (
          <p key={r.playerId} className="reveal-imposter">
            <span className="reveal-avatar" aria-hidden="true">
              {playerAvatar(r.playerId)}
            </span>
            <strong>{playerName(r.playerId)}</strong>
          </p>
        ))}
      </div>

      {!round.cancelled && (
        <>
          <div className="role-field">
            <span className="field-label">Résultat du vote</span>
            <p className="reveal-bonus">
              {round.accusedPlayerId ? (
                <>
                  <strong>{playerName(round.accusedPlayerId)}</strong> a été désigné.
                </>
              ) : (
                !lastTwo && "Aucune majorité : personne n'a été désigné."
              )}
              {lastTwo && " Il ne restait que l'imposteur et un innocent."}
            </p>
          </div>

          {imposterDetected && (
            <div className="role-field">
              <span className="field-label">Tentative bonus de l'imposteur</span>
              {!bonusAttempted ? (
                <p className="reveal-bonus">Aucune tentative : la devinette a été passée.</p>
              ) : bonusCorrect ? (
                <p className="reveal-bonus vote-result-win">
                  ✅ Lieu deviné (« {round.guessedLocation} ») : +1 point bonus.
                </p>
              ) : (
                <p className="reveal-bonus vote-result-lose">
                  ❌ Lieu raté (« {round.guessedLocation} ») : pas de point bonus.
                </p>
              )}
            </div>
          )}

          <div className="role-field">
            <span className="field-label">Points de la manche</span>
            <ul className="reveal-points">
              {imposterDetected ? (
                <li>🟢 Imposteur démasqué : chaque innocent marque 1 point.</li>
              ) : (
                <li>🕵️ Imposteur non démasqué : l'imposteur marque 1 point.</li>
              )}
              {bonusCorrect && <li>🎯 Bonus lieu deviné : l'imposteur marque 1 point.</li>}
            </ul>
          </div>
        </>
      )}

      <div className="role-field">
        <span className="field-label">Rôles de la manche</span>
        <ul className="player-list">
          {roles.map((r) => (
            <li key={r.playerId} className="player-item">
              <span className="player-avatar" aria-hidden="true">
                {playerAvatar(r.playerId)}
              </span>
              <span className="player-pseudo">{playerName(r.playerId)}</span>
              {r.isImposter ? (
                <span className="role-badge role-badge-imposter">🕵️ Imposteur</span>
              ) : (
                <span className="role-badge role-badge-innocent">{r.activity}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
