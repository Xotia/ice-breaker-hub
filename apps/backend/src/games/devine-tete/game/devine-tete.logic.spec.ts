import { CATEGORIES } from '../data/devine-tete-names';
import {
  DevineTeteState,
  endRound,
  initialState,
  markFound,
  pointsFor,
  removePlayer,
  setSettings,
  startRound,
} from './devine-tete.logic';

const PLAYERS = ['a', 'b', 'c', 'd'];

const started = (players = PLAYERS, state = initialState()) =>
  startRound(state, players, state.round)!;

const found = (state: DevineTeteState, ...ids: string[]) =>
  ids.reduce((s, id) => markFound(s, id, s.round)!, state);

const namesOf = (state: DevineTeteState) =>
  state.participants.map((p) => p.name);

describe('noms à deviner', () => {
  it('ne contiennent aucun doublon ni vide, même entre catégories', () => {
    const all: string[] = CATEGORIES.flatMap((c) => [...c.names]);
    expect(new Set(all.map((n) => n.toLowerCase())).size).toBe(all.length);
    expect(all.every((n) => n.trim() === n && n.length > 0)).toBe(true);
  });
});

describe('réglages', () => {
  it('tout coché et « On rejoue après un oui » désactivé par défaut', () => {
    expect(initialState().replayAfterYes).toBe(false);
    expect(initialState().categories).toHaveLength(CATEGORIES.length);
  });

  it('ignore les catégories inconnues et refuse une liste vide', () => {
    const state = setSettings(initialState(), {
      categories: ['animaux', 'inconnue'],
      replayAfterYes: true,
    });
    expect(state.categories).toEqual(['animaux']);
    expect(state.replayAfterYes).toBe(true);
    expect(() =>
      setSettings(state, { categories: [], replayAfterYes: true }),
    ).toThrow('au moins une catégorie');
    expect(() => setSettings(state, { categories: ['animaux'] })).toThrow();
  });

  it('refuse un changement pendant la manche', () => {
    expect(() =>
      setSettings(started(), {
        categories: ['animaux'],
        replayAfterYes: true,
      }),
    ).toThrow('pendant une manche');
  });
});

describe('distribution', () => {
  it('donne un nom différent à chacun, pris dans les catégories choisies', () => {
    const state = started(
      PLAYERS,
      setSettings(initialState(), {
        categories: ['animaux'],
        replayAfterYes: false,
      }),
    );
    const animals: readonly string[] = CATEGORIES[3].names;
    expect(new Set(namesOf(state)).size).toBe(PLAYERS.length);
    expect(namesOf(state).every((n) => animals.includes(n))).toBe(true);
  });

  it('ne redonne pas un nom avant épuisement du paquet', () => {
    let state = started();
    const first = namesOf(state);
    state = startRound(endRound(state, 1)!, PLAYERS, 1)!;
    expect(namesOf(state).some((n) => first.includes(n))).toBe(false);

    const all: string[] = CATEGORIES.flatMap((c) => [...c.names]);
    const exhausted = { ...initialState(), usedNames: all };
    expect(started(PLAYERS, exhausted).usedNames).toHaveLength(PLAYERS.length);
  });

  it('exige deux joueurs', () => {
    expect(() => started(['a'])).toThrow('au moins 2 joueurs');
  });

  it('ignore un second « Lancer » et un lancement pendant la manche', () => {
    const state = started();
    expect(startRound(state, PLAYERS, state.round)).toBeNull();
    const recap = endRound(state, 1)!;
    expect(startRound(recap, PLAYERS, 0)).toBeNull();
  });
});

describe('arrivées et points', () => {
  it('donne 4, 3, 2 puis 1 point et ferme la manche au dernier', () => {
    const state = found(started(), 'c', 'a', 'd');
    expect(state.phase).toBe('round');
    const done = found(state, 'b');
    expect(done.phase).toBe('recap');
    expect(done.scores).toEqual({ c: 4, a: 3, d: 2, b: 1 });
  });

  it('additionne les manches', () => {
    const first = found(started(['a', 'b']), 'a', 'b');
    const second = found(startRound(first, ['a', 'b'], first.round)!, 'b', 'a');
    expect(second.scores).toEqual({ a: 3, b: 3 });
  });

  it('ignore un double appui, une manche passée et un inconnu', () => {
    const state = found(started(), 'a');
    expect(markFound(state, 'a', state.round)).toBeNull();
    expect(markFound(state, 'b', state.round - 1)).toBeNull();
    expect(markFound(state, 'z', state.round)).toBeNull();
  });

  it("ne donne rien à qui n'a pas trouvé quand l'hôte termine", () => {
    const state = endRound(found(started(), 'b'), 1)!;
    expect(state.phase).toBe('recap');
    expect(state.scores).toEqual({ b: 4 });
    expect(pointsFor(state, null)).toBe(0);
    expect(markFound(state, 'a', 1)).toBeNull();
  });
});

describe('départs', () => {
  it('ne bloque pas la manche et garde le barème du départ', () => {
    const state = removePlayer(found(started(), 'a'), 'b');
    expect(state.participants.map((p) => p.playerId)).toEqual(['a', 'c', 'd']);
    const done = found(state, 'c', 'd');
    expect(done.phase).toBe('recap');
    expect(done.scores).toEqual({ a: 4, c: 3, d: 2 });
  });

  it('ferme la manche si le partant était le dernier à chercher', () => {
    const state = removePlayer(found(started(['a', 'b']), 'a'), 'b');
    expect(state.phase).toBe('recap');
  });

  it('garde la place de qui avait trouvé avant de partir', () => {
    const state = removePlayer(found(started(), 'a'), 'a');
    expect(state.participants).toHaveLength(4);
    expect(found(state, 'b').scores.b).toBe(3);
  });
});
