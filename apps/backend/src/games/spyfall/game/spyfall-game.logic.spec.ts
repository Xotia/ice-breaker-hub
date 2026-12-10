import { SpyfallPhase, type ISpyfallLocation } from '@spyfall/shared';
import { SPYFALL_LOCATIONS } from '../data/spyfall-locations';
import {
  assignRoles,
  departureEffect,
  isVoteComplete,
  pickUnusedLocation,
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

describe('departureEffect', () => {
  it("annule la manche si l'imposteur part avant la fin du vote", () => {
    for (const phase of [
      SpyfallPhase.ROLE_REVEAL,
      SpyfallPhase.DISCUSSION,
      SpyfallPhase.VOTE,
    ]) {
      expect(departureEffect(phase, true)).toBe('cancel-round');
    }
  });

  it("clôt la manche sans bonus si l'imposteur part pendant sa devinette", () => {
    expect(departureEffect(SpyfallPhase.BONUS_GUESS, true)).toBe('skip-bonus');
  });

  it('ne change rien pour un innocent, ni sur une manche déjà révélée', () => {
    expect(departureEffect(SpyfallPhase.VOTE, false)).toBe('none');
    expect(departureEffect(SpyfallPhase.BONUS_GUESS, false)).toBe('none');
    expect(departureEffect(SpyfallPhase.ROUND_RESULTS, true)).toBe('none');
  });
});

describe('isVoteComplete', () => {
  it('attend chaque votant attendu', () => {
    expect(isVoteComplete(['a', 'b'], ['a', 'b', 'c'])).toBe(false);
    expect(isVoteComplete(['a', 'b', 'c'], ['a', 'b', 'c'])).toBe(true);
  });

  it('ignore les votes de joueurs qui ne sont plus attendus (partis ou coupés)', () => {
    expect(isVoteComplete(['a', 'b', 'parti'], ['a', 'b', 'c'])).toBe(false);
    expect(isVoteComplete(['a', 'parti'], ['a'])).toBe(true);
  });

  it("n'est jamais complet sans votant attendu", () => {
    expect(isVoteComplete([], [])).toBe(false);
  });
});

describe('SPYFALL_LOCATIONS', () => {
  it('propose au moins 25 lieux, aux noms uniques', () => {
    const names = SPYFALL_LOCATIONS.map((l) =>
      l.name.trim().toLocaleLowerCase(),
    );
    expect(names.length).toBeGreaterThanOrEqual(25);
    expect(new Set(names).size).toBe(names.length);
  });

  it('donne à chaque lieu au moins 8 activités distinctes (7 innocents à 8 joueurs)', () => {
    for (const location of SPYFALL_LOCATIONS) {
      expect(new Set(location.activities).size).toBeGreaterThanOrEqual(8);
    }
  });
});

describe('pickUnusedLocation', () => {
  const lieux = [{ name: 'A' }, { name: 'B' }, { name: 'C' }];

  it("ne retire jamais un lieu déjà joué tant qu'il en reste", () => {
    for (const r of [0, 0.5, 0.99]) {
      expect(pickUnusedLocation(lieux, ['A', 'C'], () => r).name).toBe('B');
    }
  });

  it('joue tous les lieux une fois avant de recommencer', () => {
    const joues: string[] = [];
    for (let i = 0; i < lieux.length; i++) {
      joues.push(pickUnusedLocation(lieux, joues).name);
    }
    expect([...joues].sort()).toEqual(['A', 'B', 'C']);
  });

  it("une fois tout joué, n'enchaîne pas le dernier lieu", () => {
    for (const r of [0, 0.5, 0.99]) {
      expect(pickUnusedLocation(lieux, ['A', 'B', 'C'], () => r).name).not.toBe(
        'C',
      );
    }
  });
});
