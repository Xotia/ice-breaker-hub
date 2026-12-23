import { UndercoverPhase } from '@undercover/shared';
import {
  allVotersHaveVoted,
  assignRoles,
  checkWinner,
  ensureMrWhiteNotFirst,
  isRoundConfigValid,
  normalizeWord,
  resolveDeparture,
  resolveMrWhiteGuess,
  shuffle,
  tallyVotes,
  type RandomFn,
  type WordPair,
} from './undercover-game.logic';
import { UNDERCOVER_WORD_PAIRS } from '../data/undercover-word-pairs';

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

  it('les infiltrés gagnent quand il ne reste qu’un civil', () => {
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

  it('les infiltrés gagnent à 1 contre 1 même sans undercover vivant, grâce à Mr. White (régression blocage)', () => {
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

  it('la partie continue tant qu’il reste deux civils face à Mr. White', () => {
    const roles = [
      { role: 'CIVILIAN' as const, eliminated: false },
      { role: 'CIVILIAN' as const, eliminated: false },
      { role: 'MRWHITE' as const, eliminated: false },
    ];
    expect(checkWinner(roles)).toBeNull();
  });
});

describe('victoire à 3, 5 et 8 joueurs', () => {
  // « C » civil, « U » undercover, « W » Mr. White ; minuscule = éliminé ou parti.
  const table = (composition: string) =>
    [...composition].map((c, i) => ({
      playerId: `p${i}`,
      role: ({ C: 'CIVILIAN', U: 'UNDERCOVER', W: 'MRWHITE' } as const)[
        c.toUpperCase() as 'C' | 'U' | 'W'
      ],
      eliminated: c !== c.toUpperCase(),
    }));

  it.each([
    // 3 joueurs
    ['CCU', null],
    ['cCU', 'INFILTRATORS'],
    ['CCu', 'CIVILIANS'],
    ['CCW', null],
    ['cCW', 'INFILTRATORS'],
    // 5 joueurs
    ['CCCUW', null],
    ['cCCUW', null], // autant d'infiltrés que de civils : la manche continue
    ['ccCUW', 'INFILTRATORS'],
    ['CCCuW', null],
    ['CCCUw', null],
    ['CCCuw', 'CIVILIANS'],
    ['ccCCU', null],
    ['cccCU', 'INFILTRATORS'],
    // 8 joueurs
    ['CCCCCUUW', null],
    ['cccCCUUW', null], // 3 infiltrés contre 2 civils
    ['ccccCUUW', 'INFILTRATORS'],
    ['CCCCCUuw', null],
    ['CCCCCuuw', 'CIVILIANS'],
    ['CCCCCCUU', null],
    ['cccccCUU', 'INFILTRATORS'],
    ['cccccUUW', 'INFILTRATORS'], // plus aucun civil
  ])('%s → %s', (composition, winner) => {
    expect(checkWinner(table(composition))).toBe(winner);
  });

  it.each([
    ['CCCUW', 0, null],
    ['cCCUW', 1, 'INFILTRATORS'],
    ['CCCuW', 4, 'CIVILIANS'],
    ['CCCCCUUW', 0, null],
    ['cccCCUUW', 3, 'INFILTRATORS'],
    ['CCCCCuuW', 7, 'CIVILIANS'],
    ['CCU', 0, 'INFILTRATORS'],
  ])('départ : %s, le joueur %i part → %s', (composition, leaver, winner) => {
    expect(
      resolveDeparture(
        UndercoverPhase.DESCRIPTION,
        table(composition),
        `p${leaver}`,
      ).winner,
    ).toBe(winner);
  });
});

describe('isRoundConfigValid', () => {
  it.each([
    [1, false, 3, true],
    [0, true, 3, true],
    [1, true, 3, false], // 1 seul civil : gagnée d'avance
    [2, false, 3, false],
    [1, true, 4, true],
    [2, true, 5, true],
    [3, true, 5, false],
    [4, true, 8, true],
    [6, false, 8, true],
    [6, true, 8, false],
    [0, false, 5, false], // aucun infiltré : gagnée d'avance
    [-1, true, 5, false],
    [1.5, false, 5, false],
    ['1' as unknown as number, false, 5, false],
  ])(
    '%s undercover, Mr. White %s, %i joueurs → %s',
    (undercover, mrWhite, players, valid) => {
      expect(isRoundConfigValid(undercover, mrWhite, players)).toBe(valid);
    },
  );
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

  it.each([
    ['cafe', 'Café'],
    ['CAFÉ', 'cafe'],
    ['arc en ciel', 'Arc-en-ciel'],
    ['arcenciel', 'Arc-en-ciel'],
    ['lepee', 'L’Épée'],
    ["l'epee", 'L’Épée'],
    ['oeuf', 'Œuf'],
  ])('accepte « %s » pour « %s »', (guess, word) => {
    expect(resolveMrWhiteGuess(guess, word)).toBe(true);
  });

  it('ne tolère pas le pluriel', () => {
    expect(resolveMrWhiteGuess('cafés', 'Café')).toBe(false);
  });

  it('ne confond aucun mot du paquet avec un autre', () => {
    const words = new Set(
      UNDERCOVER_WORD_PAIRS.flatMap((p) => [p.civilian, p.undercover]),
    );
    expect(new Set([...words].map(normalizeWord)).size).toBe(words.size);
    for (const pair of UNDERCOVER_WORD_PAIRS) {
      expect(normalizeWord(pair.civilian)).not.toBe(
        normalizeWord(pair.undercover),
      );
    }
  });
});

describe('allVotersHaveVoted', () => {
  it('exige un vote de chaque votant attendu', () => {
    const votes = [{ voterId: 'a' }, { voterId: 'b' }];
    expect(allVotersHaveVoted(['a', 'b'], votes)).toBe(true);
    expect(allVotersHaveVoted(['a', 'b', 'c'], votes)).toBe(false);
  });

  it("ignore le vote de quelqu'un qui n'est plus attendu", () => {
    expect(
      allVotersHaveVoted(['a'], [{ voterId: 'a' }, { voterId: 'parti' }]),
    ).toBe(true);
    expect(
      allVotersHaveVoted(['a', 'b'], [{ voterId: 'a' }, { voterId: 'parti' }]),
    ).toBe(false);
  });

  it('ne résout rien sans votant', () => {
    expect(allVotersHaveVoted([], [])).toBe(false);
  });
});

describe('resolveDeparture', () => {
  const role = (
    playerId: string,
    name: 'CIVILIAN' | 'UNDERCOVER' | 'MRWHITE',
    eliminated = false,
  ) => ({ playerId, role: name, eliminated });

  // 4 civils, 1 undercover, Mr. White.
  const roles = [
    role('c1', 'CIVILIAN'),
    role('c2', 'CIVILIAN'),
    role('c3', 'CIVILIAN'),
    role('c4', 'CIVILIAN'),
    role('u1', 'UNDERCOVER'),
    role('w1', 'MRWHITE'),
  ];

  it("compte le départ d'un civil comme une élimination sans changer la phase", () => {
    expect(resolveDeparture(UndercoverPhase.DESCRIPTION, roles, 'c1')).toEqual({
      hadRole: true,
      markEliminated: true,
      winner: null,
      nextPhase: null,
    });
  });

  it("donne la victoire aux infiltrés quand le départ d'un civil établit la parité", () => {
    const tight = [
      role('c1', 'CIVILIAN'),
      role('c2', 'CIVILIAN'),
      role('u1', 'UNDERCOVER'),
    ];
    const outcome = resolveDeparture(UndercoverPhase.VOTE, tight, 'c1');
    expect(outcome.winner).toBe('INFILTRATORS');
    expect(outcome.nextPhase).toBe(UndercoverPhase.ROUND_RESULTS);
  });

  it('donne la victoire aux civils quand le dernier infiltré part', () => {
    const outcome = resolveDeparture(
      UndercoverPhase.DESCRIPTION,
      [
        role('c1', 'CIVILIAN'),
        role('c2', 'CIVILIAN'),
        role('c3', 'CIVILIAN'),
        role('u1', 'UNDERCOVER'),
      ],
      'u1',
    );
    expect(outcome.winner).toBe('CIVILIANS');
    expect(outcome.nextPhase).toBe(UndercoverPhase.ROUND_RESULTS);
  });

  it("Mr. White qui part avant d'être démasqué ne devine pas", () => {
    const outcome = resolveDeparture(UndercoverPhase.VOTE, roles, 'w1');
    expect(outcome).toMatchObject({
      markEliminated: true,
      winner: null,
      nextPhase: null,
    });
  });

  it('traite le départ de Mr. White pendant sa devinette comme une devinette ratée', () => {
    const guessing = roles.map((r) =>
      r.playerId === 'w1' ? { ...r, eliminated: true } : r,
    );
    const outcome = resolveDeparture(
      UndercoverPhase.MRWHITE_GUESS,
      guessing,
      'w1',
    );
    expect(outcome).toEqual({
      hadRole: true,
      markEliminated: false,
      winner: null,
      nextPhase: UndercoverPhase.DESCRIPTION,
    });
  });

  it('recalcule la victoire après une devinette abandonnée', () => {
    const guessing = [
      role('c1', 'CIVILIAN'),
      role('c2', 'CIVILIAN'),
      role('w1', 'MRWHITE', true),
    ];
    const outcome = resolveDeparture(
      UndercoverPhase.MRWHITE_GUESS,
      guessing,
      'w1',
    );
    expect(outcome.winner).toBe('CIVILIANS');
    expect(outcome.nextPhase).toBe(UndercoverPhase.ROUND_RESULTS);
  });

  it('garde la devinette en cours quand un autre joueur part', () => {
    const guessing = roles.map((r) =>
      r.playerId === 'w1' ? { ...r, eliminated: true } : r,
    );
    const outcome = resolveDeparture(
      UndercoverPhase.MRWHITE_GUESS,
      guessing,
      'c1',
    );
    expect(outcome.nextPhase).toBeNull();
    expect(outcome.winner).toBeNull();
  });

  it('ne calcule pas la victoire quand un autre joueur part pendant la devinette', () => {
    // Sans la règle, le départ de c1 donnerait la parité (1 civil, 1 undercover).
    const guessing = [
      role('c1', 'CIVILIAN'),
      role('c2', 'CIVILIAN'),
      role('u1', 'UNDERCOVER'),
      role('w1', 'MRWHITE', true),
    ];
    expect(
      resolveDeparture(UndercoverPhase.MRWHITE_GUESS, guessing, 'c1'),
    ).toEqual({
      hadRole: true,
      markEliminated: true,
      winner: null,
      nextPhase: null,
    });
  });

  it('ne touche pas un joueur déjà éliminé', () => {
    const withOut = roles.map((r) =>
      r.playerId === 'c1' ? { ...r, eliminated: true } : r,
    );
    const outcome = resolveDeparture(
      UndercoverPhase.DESCRIPTION,
      withOut,
      'c1',
    );
    expect(outcome.markEliminated).toBe(false);
    expect(outcome.nextPhase).toBeNull();
  });

  it('ne touche pas une manche terminée ni un joueur sans rôle', () => {
    expect(
      resolveDeparture(UndercoverPhase.ROUND_RESULTS, roles, 'c1'),
    ).toMatchObject({
      markEliminated: false,
      nextPhase: null,
    });
    expect(resolveDeparture(UndercoverPhase.VOTE, roles, 'inconnu')).toEqual({
      hadRole: false,
      markEliminated: false,
      winner: null,
      nextPhase: null,
    });
  });
});
