import {
  BlindTestPhase,
  ExtractOutcome,
  type IBlindTestExtract,
} from '@blind-test/shared';
import {
  addPoint,
  buzz,
  markCorrect,
  markWrong,
  newExtract,
  openBuzzers,
  rankScores,
  reconcile,
  skip,
  successorAnimator,
} from './blind-test-game.logic';

const ELIGIBLE = ['ana', 'ben', 'chloe'];

function open(): IBlindTestExtract {
  return openBuzzers(newExtract(1));
}

function taken(by: string): IBlindTestExtract {
  return buzz(open(), by, 1, ELIGIBLE).extract;
}

describe('ouverture des buzzers', () => {
  it('un nouvel extrait est fermé, sans main ni bloqué', () => {
    expect(newExtract(3)).toEqual({
      number: 3,
      phase: BlindTestPhase.CLOSED,
      buzzedBy: null,
      blocked: [],
      outcome: null,
      winnerId: null,
    });
  });

  it("ne s'ouvre que depuis l'état fermé", () => {
    expect(open().phase).toBe(BlindTestPhase.OPEN);
    const already = taken('ana');
    expect(openBuzzers(already)).toBe(already);
  });
});

describe('buzz', () => {
  it('le premier buzz prend la main', () => {
    const result = buzz(open(), 'ben', 1, ELIGIBLE);
    expect(result.accepted).toBe(true);
    expect(result.extract.phase).toBe(BlindTestPhase.BUZZED);
    expect(result.extract.buzzedBy).toBe('ben');
  });

  it('un second buzz, même double du même joueur, est refusé et ne change rien', () => {
    const first = taken('ben');
    expect(buzz(first, 'chloe', 1, ELIGIBLE).accepted).toBe(false);
    expect(buzz(first, 'ben', 1, ELIGIBLE).accepted).toBe(false);
    expect(buzz(first, 'chloe', 1, ELIGIBLE).extract).toBe(first);
  });

  it('est refusé buzzers fermés', () => {
    expect(buzz(newExtract(1), 'ana', 1, ELIGIBLE).accepted).toBe(false);
  });

  it("est refusé s'il vient d'un extrait précédent ou d'un numéro invalide", () => {
    const current = openBuzzers(newExtract(2));
    expect(buzz(current, 'ana', 1, ELIGIBLE).accepted).toBe(false);
    expect(buzz(current, 'ana', '2', ELIGIBLE).accepted).toBe(false);
    expect(buzz(current, 'ana', undefined, ELIGIBLE).accepted).toBe(false);
    expect(buzz(current, 'ana', 2, ELIGIBLE).accepted).toBe(true);
  });

  it("est refusé pour l'animateur, absent de la liste des joueurs", () => {
    expect(buzz(open(), 'animateur', 1, ELIGIBLE).accepted).toBe(false);
  });

  it('est refusé pour un joueur bloqué', () => {
    const wrong = markWrong(taken('ana'), ELIGIBLE);
    expect(wrong.phase).toBe(BlindTestPhase.OPEN);
    expect(buzz(wrong, 'ana', 1, ELIGIBLE).accepted).toBe(false);
    expect(buzz(wrong, 'ben', 1, ELIGIBLE).accepted).toBe(true);
  });

  it('est refusé une fois l’extrait terminé', () => {
    expect(buzz(skip(open()), 'ana', 1, ELIGIBLE).accepted).toBe(false);
  });
});

describe('jugement', () => {
  it('une bonne réponse donne le point au joueur qui a la main et termine l’extrait', () => {
    const { extract, scorerId } = markCorrect(taken('chloe'));
    expect(scorerId).toBe('chloe');
    expect(extract.phase).toBe(BlindTestPhase.ENDED);
    expect(extract.outcome).toBe(ExtractOutcome.CORRECT);
    expect(extract.winnerId).toBe('chloe');
    expect(extract.buzzedBy).toBeNull();
  });

  it('une bonne réponse sans main ne marque rien', () => {
    const base = open();
    expect(markCorrect(base)).toEqual({ extract: base, scorerId: null });
  });

  it('une mauvaise réponse bloque le joueur et rouvre les buzzers pour les autres', () => {
    const next = markWrong(taken('ana'), ELIGIBLE);
    expect(next.phase).toBe(BlindTestPhase.OPEN);
    expect(next.buzzedBy).toBeNull();
    expect(next.blocked).toEqual(['ana']);
    expect(next.outcome).toBeNull();
  });

  it('une mauvaise réponse sans main est ignorée', () => {
    const base = open();
    expect(markWrong(base, ELIGIBLE)).toBe(base);
  });

  it("si tous les joueurs sont bloqués, l'extrait se termine sans point", () => {
    let extract = open();
    for (const id of ELIGIBLE) {
      extract = markWrong(buzz(extract, id, 1, ELIGIBLE).extract, ELIGIBLE);
    }
    expect(extract.phase).toBe(BlindTestPhase.ENDED);
    expect(extract.outcome).toBe(ExtractOutcome.ALL_BLOCKED);
    expect(extract.winnerId).toBeNull();
    expect(extract.blocked).toEqual(ELIGIBLE);
  });

  it('« Passer l’extrait » termine sans point depuis fermé, ouvert ou pris', () => {
    for (const extract of [newExtract(1), open(), taken('ana')]) {
      const next = skip(extract);
      expect(next.phase).toBe(BlindTestPhase.ENDED);
      expect(next.outcome).toBe(ExtractOutcome.SKIPPED);
      expect(next.buzzedBy).toBeNull();
      expect(next.winnerId).toBeNull();
    }
    const done = skip(open());
    expect(skip(done)).toBe(done);
  });
});

describe('départs et changement d’animateur (reconcile)', () => {
  it('le joueur qui avait la main part : les buzzers rouvrent pour les autres', () => {
    const next = reconcile(taken('ana'), ['ben', 'chloe']);
    expect(next.phase).toBe(BlindTestPhase.OPEN);
    expect(next.buzzedBy).toBeNull();
    expect(next.blocked).toEqual([]);
  });

  it('un bloqué qui part est retiré des bloqués', () => {
    const wrong = markWrong(taken('ana'), ELIGIBLE);
    expect(reconcile(wrong, ['ben', 'chloe']).blocked).toEqual([]);
  });

  it("s'il ne reste que des bloqués, l'extrait se termine sans point", () => {
    // ana bloquée, ben part : seule chloe reste, libre.
    const wrong = markWrong(taken('ana'), ELIGIBLE);
    expect(reconcile(wrong, ['ana', 'chloe']).phase).toBe(BlindTestPhase.OPEN);
    // chloe et ben partent : ana, bloquée, est seule.
    const alone = reconcile(wrong, ['ana']);
    expect(alone.phase).toBe(BlindTestPhase.ENDED);
    expect(alone.outcome).toBe(ExtractOutcome.ALL_BLOCKED);
  });

  it('un extrait fermé ou terminé n’est pas touché par un départ', () => {
    const closed = newExtract(1);
    expect(reconcile(closed, ['ben']).phase).toBe(BlindTestPhase.CLOSED);
    const done = skip(open());
    expect(reconcile(done, [])).toBe(done);
  });

  it('un joueur qui devient animateur et avait la main la perd', () => {
    const next = reconcile(taken('ben'), ['ana', 'chloe']);
    expect(next.phase).toBe(BlindTestPhase.OPEN);
    expect(next.buzzedBy).toBeNull();
  });
});

describe('animateur de remplacement', () => {
  it("l'hôte en place devient animateur", () => {
    expect(successorAnimator('ben', ['ana', 'ben', 'chloe'], 'ana')).toBe(
      'ben',
    );
  });

  it('à défaut d’hôte, le premier joueur restant', () => {
    expect(successorAnimator(null, ['ana', 'ben', 'chloe'], 'ana')).toBe('ben');
    expect(successorAnimator('ana', ['ana', 'ben'], 'ana')).toBe('ben');
    expect(successorAnimator(null, ['ana'], 'ana')).toBeNull();
  });
});

describe('score et classement', () => {
  it('+1 par bonne réponse, sans modifier l’entrée', () => {
    const scores = { ana: 1 };
    expect(addPoint(scores, 'ana')).toEqual({ ana: 2 });
    expect(addPoint(scores, 'ben')).toEqual({ ana: 1, ben: 1 });
    expect(scores).toEqual({ ana: 1 });
  });

  it('classe du plus haut au plus bas, zéro point compris', () => {
    expect(rankScores({ ben: 2, ana: 1 }, ['ana', 'ben', 'chloe'])).toEqual([
      { playerId: 'ben', points: 2, rank: 1 },
      { playerId: 'ana', points: 1, rank: 2 },
      { playerId: 'chloe', points: 0, rank: 3 },
    ]);
  });

  it('gère les égalités : 3, 3, 1 donne les rangs 1, 1, 3', () => {
    const ranked = rankScores({ ana: 3, ben: 3, chloe: 1 }, [
      'ana',
      'ben',
      'chloe',
    ]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 1, 3]);
  });

  it('tous à zéro : tous premiers ex æquo', () => {
    const ranked = rankScores({}, ['ana', 'ben', 'chloe']);
    expect(ranked.map((r) => r.rank)).toEqual([1, 1, 1]);
  });

  it("ignore les points de qui n'est pas dans la liste (animateur)", () => {
    const ranked = rankScores({ ana: 5, ben: 1 }, ['ben', 'chloe']);
    expect(ranked.map((r) => r.playerId)).toEqual(['ben', 'chloe']);
  });
});
