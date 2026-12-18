// Révélation d'une manche : le thème réel, qui l'a trouvé, les points gagnés.

import type {
  IPlayer,
  IRankKingRoundEnded,
  IRankKingRoundView,
} from '@rank-king/shared';

interface Props {
  round: IRankKingRoundView;
  ended: IRankKingRoundEnded;
  players: IPlayer[];
}

export default function RoundResult({ round, ended, players }: Props) {
  const names = new Map(
    [...players, ...ended.departedPlayers].map((p) => [p.id, p.pseudo]),
  );
  const nameOf = (id: string) => names.get(id) ?? 'Un joueur parti';

  if (ended.cancelled) {
    return (
      <section className="card">
        <h2 className="vote-title">Manche annulée</h2>
        <p className="hint">
          {nameOf(round.kingId)} n'est plus là pour la terminer : aucun point
          n'est attribué et la manche sera rejouée avec un autre thème. Le thème
          était : « {ended.theme} ».
        </p>
      </section>
    );
  }

  const gainOf = (id: string) =>
    ended.gains.find((g) => g.playerId === id)?.points ?? 0;

  return (
    <section className="card rk-result">
      <span className="field-label">Le thème du Roi {nameOf(round.kingId)}</span>
      <p className="rk-theme" data-testid="revealed-theme">
        {ended.theme}
      </p>

      {ended.correctPlayerIds.length === 0 ? (
        <p className="hint">Personne n'a trouvé le thème.</p>
      ) : (
        <>
          <p className="hint">Ont trouvé le thème :</p>
          <ul className="rk-found">
            {ended.correctPlayerIds.map((id) => (
              <li key={id}>
                {nameOf(id)} <span className="rk-gain">+{gainOf(id)}</span>
              </li>
            ))}
          </ul>
          <p className="hint">
            Le Roi {nameOf(round.kingId)} marque{' '}
            <span className="rk-gain">+{gainOf(round.kingId)}</span>.
          </p>
        </>
      )}
    </section>
  );
}
