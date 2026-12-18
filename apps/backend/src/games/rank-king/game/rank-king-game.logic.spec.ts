import {
  OPTION_COUNT,
  addGains,
  buildOptions,
  defaultRoundCount,
  isValidOptionIndex,
  isVoteComplete,
  pickKing,
  pickTheme,
  scoreRound,
  shuffle,
  validateRanking,
} from './rank-king-game.logic';

/** Aléa déterministe (LCG) pour des tirages reproductibles. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe('nombre de manches par défaut', () => {
  it.each([
    [4, 4],
    [6, 6],
    [7, 6],
    [10, 6],
  ])('%i joueurs -> %i manches', (players, rounds) => {
    expect(defaultRoundCount(players)).toBe(rounds);
  });
});

describe('pickKing', () => {
  const players = ['a', 'b', 'c', 'd'];

  it('désigne le premier arrivé au départ', () => {
    expect(pickKing(players, [])).toBe('a');
  });

  it('fait tourner le Roi : chacun l’est une fois avant que quiconque le soit deux', () => {
    const history: string[] = [];
    for (let i = 0; i < players.length; i++) {
      history.push(pickKing(players, history));
    }
    expect([...history].sort()).toEqual(players);
    expect(pickKing(players, history)).toBe('a');
  });

  it('ignore un ancien Roi parti et choisit parmi les présents', () => {
    expect(pickKing(['b', 'c', 'd'], ['a', 'b'])).toBe('c');
  });

  it('un nouvel arrivant, jamais Roi, passe avant ceux qui l’ont déjà été', () => {
    expect(pickKing(['a', 'b', 'e'], ['a', 'b'])).toBe('e');
  });

  it('refuse une liste vide', () => {
    expect(() => pickKing([], [])).toThrow();
  });
});

describe('pickTheme', () => {
  it('ne répète jamais un thème dans une partie', () => {
    const rng = seeded(7);
    const used: number[] = [];
    for (let i = 0; i < 80; i++) {
      used.push(pickTheme(80, used, rng));
    }
    expect(new Set(used).size).toBe(80);
  });

  it('échoue quand tous les thèmes ont été joués', () => {
    expect(() => pickTheme(3, [0, 1, 2])).toThrow();
  });

  it('ne tire que parmi les thèmes restants', () => {
    for (let seed = 1; seed <= 20; seed++) {
      expect(pickTheme(5, [0, 1, 3, 4], seeded(seed))).toBe(2);
    }
  });
});

describe('buildOptions', () => {
  it('propose 4 thèmes distincts dont le vrai, et indique où il est', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { optionIds, correctIndex } = buildOptions(12, 80, seeded(seed));
      expect(optionIds).toHaveLength(OPTION_COUNT);
      expect(new Set(optionIds).size).toBe(OPTION_COUNT);
      expect(optionIds[correctIndex]).toBe(12);
      expect(optionIds.every((id) => id >= 0 && id < 80)).toBe(true);
    }
  });

  it('place le vrai thème à toutes les positions selon l’aléa', () => {
    const positions = new Set<number>();
    for (let seed = 1; seed <= 200; seed++) {
      positions.add(buildOptions(0, 80, seeded(seed)).correctIndex);
    }
    expect(positions.size).toBe(OPTION_COUNT);
  });

  it('exige assez de thèmes pour les leurres', () => {
    expect(() => buildOptions(0, 3)).toThrow();
  });
});

describe('shuffle', () => {
  it('garde les mêmes éléments sans modifier l’original', () => {
    const items = [1, 2, 3, 4, 5];
    const mixed = shuffle(items, seeded(3));
    expect(items).toEqual([1, 2, 3, 4, 5]);
    expect([...mixed].sort()).toEqual(items);
  });
});

describe('validateRanking', () => {
  const expected = ['b', 'c', 'd'];

  it('accepte une permutation des autres joueurs', () => {
    expect(validateRanking(expected, ['d', 'b', 'c'])).toEqual(['d', 'b', 'c']);
  });

  it('refuse un classement incomplet', () => {
    expect(validateRanking(expected, ['b', 'c'])).toBeNull();
  });

  it('refuse un doublon', () => {
    expect(validateRanking(expected, ['b', 'b', 'c'])).toBeNull();
  });

  it('écarte un joueur parti entre-temps', () => {
    expect(validateRanking(expected, ['d', 'x', 'b', 'c'])).toEqual([
      'd',
      'b',
      'c',
    ]);
  });

  it('refuse un classement auquel il manque un joueur arrivé entre-temps', () => {
    expect(validateRanking([...expected, 'e'], ['d', 'b', 'c'])).toBeNull();
  });

  it('refuse ce qui n’est pas une liste de chaînes', () => {
    expect(validateRanking(expected, 'bcd')).toBeNull();
    expect(validateRanking(expected, ['b', 'c', 3])).toBeNull();
  });
});

describe('vote', () => {
  it('accepte seulement un entier de 0 à 3', () => {
    expect(isValidOptionIndex(0)).toBe(true);
    expect(isValidOptionIndex(3)).toBe(true);
    expect(isValidOptionIndex(4)).toBe(false);
    expect(isValidOptionIndex(-1)).toBe(false);
    expect(isValidOptionIndex(1.5)).toBe(false);
    expect(isValidOptionIndex('1')).toBe(false);
  });

  it('est terminé quand tous les votants attendus ont voté', () => {
    expect(isVoteComplete(['b', 'c'], { b: 0 })).toBe(false);
    expect(isVoteComplete(['b', 'c'], { b: 0, c: 3 })).toBe(true);
  });

  it('un vote pour la proposition 0 compte comme un vote', () => {
    expect(isVoteComplete(['b'], { b: 0 })).toBe(true);
  });

  it('n’est jamais terminé sans votant attendu', () => {
    expect(isVoteComplete([], {})).toBe(false);
  });

  it('ignore les votes de joueurs non attendus (partis ou coupés)', () => {
    expect(isVoteComplete(['b'], { b: 1, z: 2 })).toBe(true);
  });
});

describe('score d’une manche', () => {
  it('donne +2 à chaque joueur qui a trouvé et +1 au Roi par devineur', () => {
    const { correctPlayerIds, gains } = scoreRound(
      'k',
      ['b', 'c', 'd'],
      { b: 2, c: 2, d: 0 },
      2,
    );
    expect(correctPlayerIds.sort()).toEqual(['b', 'c']);
    expect(gains).toEqual({ b: 2, c: 2, k: 2 });
  });

  it('ne rapporte rien à personne si personne ne trouve', () => {
    const { correctPlayerIds, gains } = scoreRound(
      'k',
      ['b', 'c'],
      { b: 1, c: 3 },
      0,
    );
    expect(correctPlayerIds).toEqual([]);
    expect(gains).toEqual({});
  });

  it('le Roi ne marque jamais plus que le nombre de devineurs', () => {
    const { correctPlayerIds, gains } = scoreRound(
      'k',
      ['b', 'c', 'd', 'e'],
      { b: 1, c: 1, d: 1, e: 1 },
      1,
    );
    expect(gains.k).toBeLessThanOrEqual(correctPlayerIds.length);
    expect(gains.k).toBe(4);
  });

  it('un joueur sans vote ne marque pas', () => {
    const { gains } = scoreRound('k', ['b'], { b: 0 }, 0);
    expect(gains).toEqual({ b: 2, k: 1 });
  });

  it('ne compte pas un éventuel vote du Roi', () => {
    const { correctPlayerIds, gains } = scoreRound(
      'k',
      ['k', 'b'],
      { k: 1, b: 0 },
      1,
    );
    expect(correctPlayerIds).toEqual([]);
    expect(gains).toEqual({});
  });

  it('cumule les gains sans modifier les scores précédents', () => {
    const before = { a: 3 };
    expect(addGains(before, { a: 2, b: 1 })).toEqual({ a: 5, b: 1 });
    expect(before).toEqual({ a: 3 });
  });
});
