import type { ISpyfallLocation } from '@spyfall/shared';
import {
  assignRoles,
  resolveBonusGuess,
  resolveVote,
  shuffle,
  tallyVotes,
  type RandomFn,
} from './spyfall-game.logic';

const LOCATION: ISpyfallLocation = {
  name: 'Restaurant',
  activities: ['Chef', 'Serveur', 'Plongeur', 'Client', 'Sommelier'],
};

// RNG déterministe : renvoie successivement les valeurs fournies (puis 0).
function seededRng(values: number[]): RandomFn {
  let i = 0;
  return () => (i < values.length ? values[i++] : 0);
}

describe('shuffle', () => {
  it('conserve tous les éléments sans en perdre ni dupliquer', () => {
    const input = ['a', 'b', 'c', 'd'];
    const result = shuffle(input, seededRng([0.9, 0.1, 0.5, 0.3]));
    expect([...result].sort()).toEqual([...input].sort());
    expect(input).toEqual(['a', 'b', 'c', 'd']); // pas de mutation
  });
});

describe('assignRoles', () => {
  const players = ['p1', 'p2', 'p3', 'p4'];

  it('désigne exactement un imposteur', () => {
    const roles = assignRoles(players, LOCATION);
    expect(roles.filter((r) => r.isImposter)).toHaveLength(1);
  });

  it('ne distribue jamais deux fois la même activité (unicité par manche)', () => {
    const roles = assignRoles(players, LOCATION);
    const activities = roles
      .filter((r) => !r.isImposter)
      .map((r) => r.activity);
    expect(activities).toHaveLength(players.length - 1);
    expect(new Set(activities).size).toBe(activities.length);
    expect(activities).not.toContain(null);
  });

  it("laisse l'activité de l'imposteur à null", () => {
    // rng=0 → imposterIndex 0 (premier joueur)
    const roles = assignRoles(players, LOCATION, seededRng([0]));
    const imposter = roles.find((r) => r.isImposter);
    expect(imposter?.playerId).toBe('p1');
    expect(imposter?.activity).toBeNull();
  });

  it('échoue si le lieu manque d’activités distinctes pour les innocents', () => {
    const poor: ISpyfallLocation = { name: 'Placard', activities: ['Seul'] };
    expect(() => assignRoles(players, poor)).toThrow();
  });

  it('exige au moins 2 joueurs', () => {
    expect(() => assignRoles(['p1'], LOCATION)).toThrow();
  });
});

describe('tallyVotes', () => {
  it('retourne le joueur en majorité stricte', () => {
    const { accusedPlayerId } = tallyVotes([
      { votedPlayerId: 'p2' },
      { votedPlayerId: 'p2' },
      { votedPlayerId: 'p3' },
    ]);
    expect(accusedPlayerId).toBe('p2');
  });

  it('ne désigne personne en cas d’égalité au sommet', () => {
    const { accusedPlayerId } = tallyVotes([
      { votedPlayerId: 'p2' },
      { votedPlayerId: 'p3' },
    ]);
    expect(accusedPlayerId).toBeNull();
  });

  it('ne désigne personne sans aucun vote', () => {
    expect(tallyVotes([]).accusedPlayerId).toBeNull();
  });
});

describe('resolveVote — scoring', () => {
  const roles = [
    { playerId: 'spy', isImposter: true },
    { playerId: 'i1', isImposter: false },
    { playerId: 'i2', isImposter: false },
  ];

  it('scénario 1 : accusé = imposteur → chaque innocent +1', () => {
    const res = resolveVote(
      [
        { votedPlayerId: 'spy' },
        { votedPlayerId: 'spy' },
        { votedPlayerId: 'i1' },
      ],
      roles,
    );
    expect(res.accusedPlayerId).toBe('spy');
    expect(res.accusedIsImposter).toBe(true);
    expect(res.scoreDeltas).toEqual([
      { playerId: 'i1', delta: 1 },
      { playerId: 'i2', delta: 1 },
    ]);
  });

  it('scénario 2 : accusé ≠ imposteur → imposteur +1', () => {
    const res = resolveVote(
      [
        { votedPlayerId: 'i1' },
        { votedPlayerId: 'i1' },
        { votedPlayerId: 'spy' },
      ],
      roles,
    );
    expect(res.accusedPlayerId).toBe('i1');
    expect(res.accusedIsImposter).toBe(false);
    expect(res.scoreDeltas).toEqual([{ playerId: 'spy', delta: 1 }]);
  });

  it('égalité au sommet : imposteur non découvert → imposteur +1', () => {
    const res = resolveVote(
      [{ votedPlayerId: 'spy' }, { votedPlayerId: 'i1' }],
      roles,
    );
    expect(res.accusedPlayerId).toBeNull();
    expect(res.accusedIsImposter).toBe(false);
    expect(res.scoreDeltas).toEqual([{ playerId: 'spy', delta: 1 }]);
  });

  it('aucun vote : imposteur non découvert → imposteur +1', () => {
    const res = resolveVote([], roles);
    expect(res.accusedPlayerId).toBeNull();
    expect(res.scoreDeltas).toEqual([{ playerId: 'spy', delta: 1 }]);
  });
});

describe('resolveBonusGuess', () => {
  const roles = [
    { playerId: 'spy', isImposter: true },
    { playerId: 'i1', isImposter: false },
  ];

  it('scénario 3 : devinette correcte → imposteur +1', () => {
    const res = resolveBonusGuess('Restaurant', 'Restaurant', roles);
    expect(res.correct).toBe(true);
    expect(res.scoreDeltas).toEqual([{ playerId: 'spy', delta: 1 }]);
  });

  it('scénario 4 : devinette incorrecte → aucun point', () => {
    const res = resolveBonusGuess('Plage', 'Restaurant', roles);
    expect(res.correct).toBe(false);
    expect(res.scoreDeltas).toEqual([]);
  });

  it('comparaison tolérante à la casse et aux espaces', () => {
    expect(
      resolveBonusGuess('  restaurant ', 'Restaurant', roles).correct,
    ).toBe(true);
  });
});
