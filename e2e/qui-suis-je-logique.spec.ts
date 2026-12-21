// Logique pure de "Qui suis-je ?" : tirage, score, épuisement du paquet.
// Playwright sans navigateur, comme times-up-logique.spec.ts.
import { expect, test } from "@playwright/test";
import { CARDS, CATEGORIES } from "../apps/frontend/src/games/times-up/data/cards";
import {
  COUNTDOWN_MS,
  answer,
  createGame,
  isLastTurn,
  launch,
  nextTurn,
  scores,
  tick,
  winners,
  type GameState,
} from "../apps/frontend/src/games/qui-suis-je/lib/logic";

const DECK = ["a", "b", "c", "d", "e", "f"];
const T0 = 1_000_000;
const DEBUT = T0 + COUNTDOWN_MS;

/** Lance le tour du joueur courant et passe le décompte. */
function enTour(g: GameState): GameState {
  return tick(launch(g, T0), DEBUT);
}

function partie(deck = DECK, turns = 1): GameState {
  return createGame(deck, ["A", "B"], turns, 30);
}

test("catégories : sept, et leur réunion est le paquet de Time's Up", () => {
  expect(CATEGORIES.map((c) => c.id)).toEqual([
    "personnes",
    "personnages",
    "lieux",
    "objets",
    "films",
    "animaux",
    "expressions",
  ]);
  expect(CATEGORIES.flatMap((c): readonly string[] => c.cards)).toEqual(CARDS);
});

test("tirage : le paquet mélangé contient chaque carte une fois", () => {
  const g = createGame(DECK, ["A", "B"], 1, 30, () => 0);
  expect([...g.pile].sort()).toEqual(DECK);
  expect(g.pile).not.toEqual(DECK);
  expect(() => createGame([], ["A", "B"], 1, 30)).toThrow();
  expect(() => createGame(DECK, ["A"], 1, 30)).toThrow();
});

test("décompte puis tour, fin à l'échéance même après un long sommeil", () => {
  const g = launch(partie(), T0);
  expect(g.phase).toBe("countdown");
  expect(tick(g, DEBUT - 1)).toBe(g);
  expect(tick(g, DEBUT).phase).toBe("turn");
  expect(tick(g, DEBUT + 29_999).phase).toBe("turn");
  const fin = tick(g, T0 + 600_000);
  expect(fin.phase).toBe("recap");
  expect(fin.turns[0].map((e) => e.outcome)).toEqual(["timeout"]);
});

test("score : trouvé compte, passé non, appui tardif ignoré", () => {
  let g = enTour(partie());
  g = answer(g, "found", DEBUT + 1000);
  g = answer(g, "passed", DEBUT + 2000);
  g = answer(g, "found", DEBUT + 30_000);
  expect(g.phase).toBe("recap");
  expect(g.turns[0].map((e) => e.outcome)).toEqual(["found", "passed", "timeout"]);
  expect(scores(g)).toEqual([1, 0]);
  expect(winners(g)).toEqual([0]);
});

test("aucune carte répétée, rotation des joueurs, égalité", () => {
  let g = partie(DECK, 2);
  const vues: string[] = [];
  const ordre: number[] = [];
  while (g.phase !== "results") {
    ordre.push(g.playerIndex);
    g = enTour(g);
    vues.push(g.pile[0]);
    g = tick(g, DEBUT + 30_000);
    g = nextTurn(g);
  }
  expect(ordre).toEqual([0, 1, 0, 1]);
  expect(new Set(vues).size).toBe(4);
  expect(winners(g)).toEqual([0, 1]);
});

test("paquet épuisé : le tour s'arrête et la partie se termine", () => {
  let g = enTour(partie(["a", "b"], 3));
  g = answer(g, "found", DEBUT + 1);
  g = answer(g, "passed", DEBUT + 2);
  expect(g.pile).toEqual([]);
  expect(g.phase).toBe("recap");
  expect(isLastTurn(g)).toBe(true);
  g = nextTurn(g);
  expect(g.phase).toBe("results");
  expect(scores(g)).toEqual([1, 0]);
});

test("dernière carte affichée à la fin du temps : partie terminée aussi", () => {
  const g = tick(enTour(partie(["a"])), DEBUT + 30_000);
  expect(g.pile).toEqual([]);
  expect(nextTurn(g).phase).toBe("results");
});
