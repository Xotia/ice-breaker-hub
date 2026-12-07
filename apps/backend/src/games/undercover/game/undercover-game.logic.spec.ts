import {
  assignRoles,
  checkWinner,
  ensureMrWhiteNotFirst,
  getCurrentDescriber,
  resolveMrWhiteGuess,
  shuffle,
  tallyVotes,
  type RandomFn,
  type WordPair,
} from './undercover-game.logic';

const WORDS: WordPair = { civilian: 'Chat', undercover: 'Chien' };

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
  const players = ['p1', 'p2', 'p3', 'p4', 'p5'];

  it('distribue le bon nombre de rôles sans Mr. White', () => {
    const { assignments: roles } = assignRoles(players, 2, false, WORDS);
    expect(roles.filter((r) => r.role === 'UNDERCOVER')).toHaveLength(2);
    expect(roles.filter((r) => r.role === 'MRWHITE')).toHaveLength(0);
    expect(roles.filter((r) => r.role === 'CIVILIAN')).toHaveLength(3);
  });

  it('distribue le bon nombre de rôles avec Mr. White', () => {
    const { assignments: roles } = assignRoles(players, 1, true, WORDS);
    expect(roles.filter((r) => r.role === 'UNDERCOVER')).toHaveLength(1);
    expect(roles.filter((r) => r.role === 'MRWHITE')).toHaveLength(1);
    expect(roles.filter((r) => r.role === 'CIVILIAN')).toHaveLength(3);
  });

  it('tous les civils ont le même mot, tous les undercover ont le même mot différent, les deux issus de la paire', () => {
    const { assignments: roles } = assignRoles(players, 2, false, WORDS);
    const civilians = roles.filter((r) => r.role === 'CIVILIAN');
    const undercovers = roles.filter((r) => r.role === 'UNDERCOVER');

    const civilWord = civilians[0].word;
    const ucWord = undercovers[0].word;

    expect(civilians.every((r) => r.word === civilWord)).toBe(true);
    expect(undercovers.every((r) => r.word === ucWord)).toBe(true);
    expect(civilWord).not.toBe(ucWord);
    expect([WORDS.civilian, WORDS.undercover]).toContain(civilWord);
    expect([WORDS.civilian, WORDS.undercover]).toContain(ucWord);
  });

  it('la polarité des mots est aléatoire (swap possible) et cohérente entre les mots renvoyés et les mots des joueurs', () => {
    // rng() < 0.5 → swap ; les deux premières valeurs contrôlent swap puis shuffle
    const normal = assignRoles(
      players,
      1,
      false,
      WORDS,
      seededRng([0.9, 0, 0, 0, 0, 0]),
    );
    const swapped = assignRoles(
      players,
      1,
      false,
      WORDS,
      seededRng([0.1, 0, 0, 0, 0, 0]),
    );

    const civilNormal = normal.assignments.find(
      (r) => r.role === 'CIVILIAN',
    )!.word;
    const civilSwapped = swapped.assignments.find(
      (r) => r.role === 'CIVILIAN',
    )!.word;
    const undercoverNormal = normal.assignments.find(
      (r) => r.role === 'UNDERCOVER',
    )!.word;
    const undercoverSwapped = swapped.assignments.find(
      (r) => r.role === 'UNDERCOVER',
    )!.word;

    expect(civilNormal).not.toBe(civilSwapped);
    expect([WORDS.civilian, WORDS.undercover]).toContain(civilNormal);
    expect([WORDS.civilian, WORDS.undercover]).toContain(civilSwapped);

    // Régression désynchro : `civilianWord`/`undercoverWord` renvoyés par
    // `assignRoles` doivent toujours correspondre exactement au `word`
    // effectivement distribué aux joueurs de chaque camp.
    expect(normal.civilianWord).toBe(civilNormal);
    expect(normal.undercoverWord).toBe(undercoverNormal);
    expect(swapped.civilianWord).toBe(civilSwapped);
    expect(swapped.undercoverWord).toBe(undercoverSwapped);
  });

  it('laisse toujours le mot de Mr. White à null', () => {
    const { assignments: roles } = assignRoles(players, 1, true, WORDS);
    const mrWhite = roles.find((r) => r.role === 'MRWHITE');
    expect(mrWhite?.word).toBeNull();
  });

  it('échoue si la config ne laisse aucun civil', () => {
    expect(() => assignRoles(players, 4, true, WORDS)).toThrow();
    expect(() => assignRoles(players, 5, false, WORDS)).toThrow();
  });
});

describe('ensureMrWhiteNotFirst', () => {
  const turnOrder = ['p1', 'p2', 'p3', 'p4'];

  it("renvoie une copie inchangée quand Mr. White n'est pas premier", () => {
    const result = ensureMrWhiteNotFirst(turnOrder, 'p2');
    expect(result).toEqual(turnOrder);
    expect(result).not.toBe(turnOrder); // copie, pas la même référence
  });

  it('renvoie une copie inchangée quand mrWhitePlayerId est null', () => {
    const result = ensureMrWhiteNotFirst(turnOrder, null);
    expect(result).toEqual(turnOrder);
    expect(result).not.toBe(turnOrder);
  });

  it('permute Mr. White hors de la première position quand il y est', () => {
    const result = ensureMrWhiteNotFirst(turnOrder, 'p1', seededRng([0.5]));
    expect(result[0]).not.toBe('p1');
    expect([...result].sort()).toEqual([...turnOrder].sort());
    expect(result).toHaveLength(turnOrder.length);
  });
});

describe('getCurrentDescriber', () => {
  const turnOrder = ['p1', 'p2', 'p3', 'p4'];

  it('renvoie le premier joueur non éliminé et n’ayant pas encore décrit', () => {
    const result = getCurrentDescriber(turnOrder, new Set(), new Set(['p1']));
    expect(result).toBe('p2');
  });

  it('saute les joueurs éliminés', () => {
    const result = getCurrentDescriber(turnOrder, new Set(['p1']), new Set());
    expect(result).toBe('p2');
  });

  it('renvoie null quand tout le monde a décrit', () => {
    const result = getCurrentDescriber(
      turnOrder,
      new Set(),
      new Set(['p1', 'p2', 'p3', 'p4']),
    );
    expect(result).toBeNull();
  });

  it('renvoie null quand les non-éliminés ont tous décrit', () => {
    const result = getCurrentDescriber(
      turnOrder,
      new Set(['p4']),
      new Set(['p1', 'p2', 'p3']),
    );
    expect(result).toBeNull();
  });
});

describe('tallyVotes', () => {
  it('élimine le joueur en majorité stricte', () => {
    const { eliminatedPlayerId } = tallyVotes([
      { voterId: 'v1', votedPlayerId: 'p2' },
      { voterId: 'v2', votedPlayerId: 'p2' },
      { voterId: 'v3', votedPlayerId: 'p3' },
    ]);
    expect(eliminatedPlayerId).toBe('p2');
  });

  it('n’élimine personne en cas d’égalité au sommet', () => {
    const { eliminatedPlayerId } = tallyVotes([
      { voterId: 'v1', votedPlayerId: 'p2' },
      { voterId: 'v2', votedPlayerId: 'p3' },
    ]);
    expect(eliminatedPlayerId).toBeNull();
  });

  it('n’élimine personne sans aucun vote', () => {
    expect(tallyVotes([]).eliminatedPlayerId).toBeNull();
  });
});

describe('checkWinner', () => {
  it('les civils gagnent quand plus aucun infiltré n’est vivant', () => {
    const roles = [
      { role: 'CIVILIAN' as const, eliminated: false },
      { role: 'CIVILIAN' as const, eliminated: false },
      { role: 'UNDERCOVER' as const, eliminated: true },
      { role: 'MRWHITE' as const, eliminated: true },
    ];
    expect(checkWinner(roles)).toBe('CIVILIANS');
  });

  it('les infiltrés gagnent par parité (autant ou plus que les civils vivants)', () => {
    const roles = [
      { role: 'CIVILIAN' as const, eliminated: false },
      { role: 'CIVILIAN' as const, eliminated: true },
      { role: 'UNDERCOVER' as const, eliminated: false },
    ];
    expect(checkWinner(roles)).toBe('INFILTRATORS');
  });

  it('la partie continue si aucune condition de victoire n’est atteinte', () => {
    const roles = [
      { role: 'CIVILIAN' as const, eliminated: false },
      { role: 'CIVILIAN' as const, eliminated: false },
      { role: 'CIVILIAN' as const, eliminated: false },
      { role: 'UNDERCOVER' as const, eliminated: false },
    ];
    expect(checkWinner(roles)).toBeNull();
  });

  it('les infiltrés gagnent par parité même sans undercover vivant, grâce à Mr. White (régression blocage 1v1)', () => {
    // Reproduction : 1 undercover éliminé au premier vote, il reste 1 civil +
    // 1 Mr. White vivants. Sans compter Mr. White dans la parité, ce cas
    // retournait `null` et bloquait la partie (2 joueurs restants ne peuvent
    // jamais produire de majorité stricte au vote → boucle infinie).
    const roles = [
      { role: 'CIVILIAN' as const, eliminated: false },
      { role: 'MRWHITE' as const, eliminated: false },
      { role: 'UNDERCOVER' as const, eliminated: true },
    ];
    expect(checkWinner(roles)).toBe('INFILTRATORS');
  });

  it('la partie continue si les infiltrés (mr. white inclus) n’ont pas encore la parité', () => {
    const roles = [
      { role: 'CIVILIAN' as const, eliminated: false },
      { role: 'CIVILIAN' as const, eliminated: false },
      { role: 'MRWHITE' as const, eliminated: false },
    ];
    expect(checkWinner(roles)).toBeNull();
  });
});

describe('resolveMrWhiteGuess', () => {
  it('devinette correcte → true', () => {
    expect(resolveMrWhiteGuess('Chat', 'Chat')).toBe(true);
  });

  it('devinette incorrecte → false', () => {
    expect(resolveMrWhiteGuess('Chien', 'Chat')).toBe(false);
  });

  it('comparaison tolérante à la casse et aux espaces', () => {
    expect(resolveMrWhiteGuess('  chat ', 'Chat')).toBe(true);
  });
});
