// Tests de la logique pure de Time's Up et du paquet de cartes. Le frontend n'a
// pas de lanceur de tests unitaires : comme tout-pile.spec.ts, on s'appuie sur
// Playwright, ici sans navigateur.
import { expect, test } from "@playwright/test";
import { CARDS } from "../apps/frontend/src/games/times-up/data/cards";
import {
  ROUND_COUNT,
  anotherTurn,
  createGame,
  currentCard,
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

/** Partie au début du premier tour, avec un paquet de `count` cartes. */
function enTour(count = 4, teams = ["A", "B"]): GameState {
  return startTurn(startRound(createGame(DECK.slice(0, count), teams, seeded(1))));
}

/** Manche 1 jusqu'au choix : la première équipe trouve `count` cartes. */
function auChoix(count: number, teams = ["A", "B"]): GameState {
  let g = enTour(12, teams);
  for (let i = 0; i < count; i++) g = found(g);
  g = endTurn(g);
  while (g.phase === "handover") g = endTurn(startTurn(g));
  return g;
}

test("paquet : au moins 241 cartes uniques et non vides", () => {
  expect(CARDS.length).toBeGreaterThanOrEqual(241);
  for (const c of CARDS) expect(c.trim(), JSON.stringify(c)).not.toBe("");
  const normalisees = CARDS.map((c) => c.trim().toLowerCase());
  expect(new Set(normalisees).size).toBe(CARDS.length);
});

test("création : 2 à 4 équipes, tout le paquet mélangé, aucune carte trouvée", () => {
  const copie = [...DECK];
  const g = createGame(DECK, ["A", "B", "C"], seeded(1));
  expect(g.teams).toEqual([
    { name: "A", score: 0 },
    { name: "B", score: 0 },
    { name: "C", score: 0 },
  ]);
  expect(g.cards).toEqual([]);
  expect([...g.pile].sort()).toEqual([...DECK].sort());
  expect(g.pile).not.toEqual(DECK);
  expect(DECK).toEqual(copie);
  expect([...shuffle(DECK, seeded(3))].sort()).toEqual([...DECK].sort());
  expect(g.round).toBe(0);
  expect(g.phase).toBe("rules");
  expect(() => createGame(DECK, ["A"])).toThrow();
  expect(() => createGame(DECK, ["A", "B", "C", "D", "E"])).toThrow();
  expect(() => createGame([], ["A", "B"])).toThrow();
});

test("carte masquée hors tour, visible pendant le tour", () => {
  const g = createGame(DECK, ["A", "B"], seeded(1));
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

test("fin du temps : équipe suivante, carte affichée remise au fond, pas perdue", () => {
  const depart = found(enTour());
  const affichee = currentCard(depart)!;
  const g = endTurn(depart);
  expect(g.teamIndex).toBe(1);
  expect(g.phase).toBe("handover");
  expect(currentCard(g)).toBeNull();
  expect(g.pile).toHaveLength(3);
  expect(g.pile.at(-1)).toBe(affichee);
  expect(currentCard(startTurn(g))).not.toBe(affichee);
});

test("manche 1 : le choix quand chaque équipe a joué, pas avant", () => {
  let g = endTurn(enTour(12, ["A", "B", "C"]));
  expect(g.phase).toBe("handover");
  g = endTurn(startTurn(g));
  expect(g.phase).toBe("handover");
  g = endTurn(startTurn(g));
  expect(g).toMatchObject({ phase: "choice", round: 0, teamIndex: 0 });
  // Refaire un tour : de nouveau un tour par équipe avant le choix.
  g = anotherTurn(g);
  expect(g).toMatchObject({ phase: "handover", teamIndex: 0 });
  g = endTurn(startTurn(g));
  g = endTurn(startTurn(g));
  expect(g.phase).toBe("handover");
  expect(endTurn(startTurn(g)).phase).toBe("choice");
});

test("aucune carte trouvée : impossible de passer à la manche 2", () => {
  const g = auChoix(0);
  expect(g.cards).toEqual([]);
  expect(nextRound(g)).toBe(g);
  expect(anotherTurn(g).phase).toBe("handover");
});

test("manches 2 et 3 : seulement les cartes trouvées, et pas de choix", () => {
  const choix = auChoix(3);
  const trouvees = [...choix.cards].sort();
  expect(trouvees).toHaveLength(3);
  let g = nextRound(choix, seeded(9));
  // Chaque équipe a joué autant : l'équipe A, dont c'est le tour, commence.
  expect(g).toMatchObject({ round: 1, phase: "rules", teamIndex: 0 });
  expect([...g.pile].sort()).toEqual(trouvees);
  for (let i = 0; i < 4; i++) {
    g = endTurn(startTurn(g.phase === "rules" ? startRound(g) : g));
    expect(g.phase).toBe("handover");
  }
  expect([...g.pile].sort()).toEqual(trouvees);
  g = startTurn(g);
  while (g.phase === "turn") g = found(g);
  g = nextRound(g, seeded(2));
  expect(g.round).toBe(2);
  expect([...g.pile].sort()).toEqual(trouvees);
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

test("paquet épuisé en manche 1 : manche suivante avec tout, équipe suivante", () => {
  let g = enTour(5);
  for (let i = 0; i < 5; i++) g = found(g);
  expect(g.phase).toBe("roundEnd");
  g = nextRound(g, seeded(9));
  expect(g).toMatchObject({ round: 1, phase: "rules", teamIndex: 1 });
  expect([...g.pile].sort()).toEqual([...DECK.slice(0, 5)].sort());
  expect(g.teams[0].score).toBe(5);
});

test("trois manches : scores cumulés par équipe et résultats", () => {
  const rng = seeded(4);
  let g = nextRound(auChoix(3, ["A", "B", "C"]), rng);
  for (let manche = 1; manche < ROUND_COUNT; manche++) {
    expect(g.round).toBe(manche);
    g = startTurn(startRound(g));
    // Premier tour de la manche : une carte trouvée, puis temps écoulé.
    g = startTurn(endTurn(found(g)));
    while (g.phase === "turn") g = found(g);
    expect(g.phase).toBe("roundEnd");
    g = nextRound(g, rng);
  }
  expect(g.phase).toBe("results");
  expect(g.teams.reduce((s, t) => s + t.score, 0)).toBe(3 * ROUND_COUNT);
  expect(g.roundScores.map((r) => r.reduce((s, x) => s + x, 0))).toEqual([3, 3, 3]);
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
