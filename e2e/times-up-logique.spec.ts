// Tests de la logique pure de Time's Up et du paquet de cartes. Le frontend n'a
// pas de lanceur de tests unitaires : comme tout-pile.spec.ts, on s'appuie sur
// Playwright, ici sans navigateur.
import { expect, test } from "@playwright/test";
import { CARDS } from "../apps/frontend/src/games/times-up/data/cards";
import {
  ROUND_COUNT,
  createGame,
  currentCard,
  drawCards,
  endTurn,
  found,
  nextRound,
  pass,
  shuffle,
  startRound,
  startTurn,
  winners,
  type GameState,
} from "../apps/frontend/src/games/times-up/lib/logic";

const DECK = Array.from({ length: 12 }, (_, i) => `carte ${i + 1}`);

/** Générateur déterministe (mulberry32) pour des tirages reproductibles. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Partie de 4 cartes à 2 équipes, au début du premier tour. */
function enTour(cardCount = 4, teams = ["A", "B"]): GameState {
  return startTurn(startRound(createGame(DECK, teams, cardCount, seeded(1))));
}

test("paquet : 200 cartes uniques et non vides", () => {
  expect(CARDS).toHaveLength(200);
  for (const c of CARDS) expect(c.trim(), JSON.stringify(c)).not.toBe("");
  const normalisees = CARDS.map((c) => c.trim().toLowerCase());
  expect(new Set(normalisees).size).toBe(CARDS.length);
});

test("tirage : cartes distinctes, bon nombre, paquet inchangé", () => {
  const copie = [...DECK];
  const tirees = drawCards(DECK, 5, seeded(2));
  expect(tirees).toHaveLength(5);
  expect(new Set(tirees).size).toBe(5);
  for (const c of tirees) expect(DECK).toContain(c);
  expect(DECK).toEqual(copie);
  expect(drawCards(DECK, 50)).toHaveLength(DECK.length);
  expect([...shuffle(DECK, seeded(3))].sort()).toEqual([...DECK].sort());
});

test("création : 2 à 4 équipes, scores à zéro, règle de la manche 1", () => {
  const g = createGame(DECK, ["A", "B", "C"], 6, seeded(1));
  expect(g.teams).toEqual([
    { name: "A", score: 0 },
    { name: "B", score: 0 },
    { name: "C", score: 0 },
  ]);
  expect(g.cards).toHaveLength(6);
  expect(g.pile).toHaveLength(6);
  expect(g.round).toBe(0);
  expect(g.phase).toBe("rules");
  expect(() => createGame(DECK, ["A"], 5)).toThrow();
  expect(() => createGame(DECK, ["A", "B", "C", "D", "E"], 5)).toThrow();
});

test("carte masquée hors tour, visible pendant le tour", () => {
  const g = createGame(DECK, ["A", "B"], 4, seeded(1));
  expect(currentCard(g)).toBeNull();
  const handover = startRound(g);
  expect(handover.phase).toBe("handover");
  expect(currentCard(handover)).toBeNull();
  expect(currentCard(startTurn(handover))).toBe(handover.pile[0]);
});

test("trouvé : +1 pour l'équipe qui joue, carte retirée", () => {
  const g = enTour();
  const carte = currentCard(g);
  const apres = found(g);
  expect(apres.teams[0].score).toBe(1);
  expect(apres.teams[1].score).toBe(0);
  expect(apres.roundScores[0]).toEqual([1, 0]);
  expect(apres.pile).toHaveLength(3);
  expect(apres.pile).not.toContain(carte);
  expect(apres.phase).toBe("turn");
});

test("passer : la carte revient au fond de la pile, sans point", () => {
  const g = enTour();
  const [premiere, deuxieme, ...reste] = g.pile;
  const apres = pass(g);
  expect(apres.pile).toEqual([deuxieme, ...reste, premiere]);
  expect(apres.teams.map((t) => t.score)).toEqual([0, 0]);
  expect(currentCard(apres)).toBe(deuxieme);
});

test("passer la dernière carte la remet en jeu", () => {
  let g = enTour(1);
  g = pass(g);
  expect(g.pile).toHaveLength(1);
  expect(g.phase).toBe("turn");
});

test("fin du temps : équipe suivante, cartes masquées, temps non reporté", () => {
  const g = endTurn(found(enTour()));
  expect(g.teamIndex).toBe(1);
  expect(g.phase).toBe("handover");
  expect(currentCard(g)).toBeNull();
  expect(g.pile).toHaveLength(3);
  expect(endTurn(startTurn(g)).teamIndex).toBe(0);
});

test("pile vide avant la fin du temps : la manche se termine", () => {
  let g = enTour(2);
  g = found(g);
  expect(g.phase).toBe("turn");
  g = found(g);
  expect(g.pile).toHaveLength(0);
  expect(g.phase).toBe("roundEnd");
  expect(currentCard(g)).toBeNull();
  // Plus d'action possible une fois la manche finie.
  expect(found(g)).toBe(g);
  expect(pass(g)).toBe(g);
  expect(endTurn(g)).toBe(g);
});

test("manche suivante : mêmes cartes remélangées, équipe suivante, scores conservés", () => {
  let g = enTour(5);
  for (let i = 0; i < 5; i++) g = found(g);
  const cartes = [...g.cards].sort();
  g = nextRound(g, seeded(9));
  expect(g.round).toBe(1);
  expect(g.phase).toBe("rules");
  expect(g.teamIndex).toBe(1);
  expect([...g.pile].sort()).toEqual(cartes);
  expect(g.teams[0].score).toBe(5);
});

test("trois manches : scores cumulés par équipe et résultats", () => {
  const rng = seeded(4);
  let g = createGame(DECK, ["A", "B", "C"], 3, rng);
  for (let manche = 0; manche < ROUND_COUNT; manche++) {
    expect(g.round).toBe(manche);
    g = startTurn(startRound(g));
    // Premier tour de la manche : une carte trouvée, puis temps écoulé.
    g = endTurn(found(g));
    g = startTurn(g);
    // Tour suivant : le reste de la pile est trouvé.
    while (g.phase === "turn") g = found(g);
    expect(g.phase).toBe("roundEnd");
    g = nextRound(g, rng);
  }
  expect(g.phase).toBe("results");
  const total = g.teams.reduce((s, t) => s + t.score, 0);
  expect(total).toBe(3 * ROUND_COUNT);
  const parManche = g.roundScores.map((r) => r.reduce((s, x) => s + x, 0));
  expect(parManche).toEqual([3, 3, 3]);
  expect(g.teams.map((t) => t.score)).toEqual(
    g.teams.map((_, i) => g.roundScores.reduce((s, r) => s + r[i], 0)),
  );
  expect(nextRound(g)).toBe(g);
});

test("vainqueurs : un seul, ou plusieurs en cas d'égalité", () => {
  const g = enTour();
  expect(winners(g)).toEqual([0, 1]);
  expect(winners(found(g))).toEqual([0]);
});
