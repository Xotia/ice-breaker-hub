// Logique pure de "Une famille en or" et validité des questions.
// Playwright sans navigateur, comme times-up-logique.spec.ts.
import { expect, test } from "@playwright/test";
import { QUESTIONS, type Question } from "../apps/frontend/src/games/famille-en-or/data/questions";
import {
  createGame,
  currentQuestion,
  designate,
  endGame,
  nextRound,
  reveal,
  revealRest,
  roundSummary,
  undo,
  winners,
  wrong,
  type GameState,
} from "../apps/frontend/src/games/famille-en-or/lib/logic";

const POOL: Question[] = ["x", "y", "z"].map((id) => ({
  id,
  text: id,
  answers: [
    { text: "a", points: 40 },
    { text: "b", points: 30 },
    { text: "c", points: 10 },
  ],
}));

function partie(rounds = 2): GameState {
  return createGame(POOL, ["Rouges", "Bleus"], rounds, () => 0);
}

const troisFautes = (g: GameState) => wrong(wrong(wrong(g)));

test("sans main désignée, ni révélation ni faute", () => {
  const g = partie();
  expect(reveal(g, 0)).toBe(g);
  expect(wrong(g)).toBe(g);
});

test("tableau complet : l'équipe qui a la main gagne la cagnotte", () => {
  let g = designate(partie(), 1);
  g = reveal(g, 0);
  expect(g.pot).toBe(40);
  expect(reveal(g, 0)).toBe(g);
  g = reveal(reveal(wrong(g), 1), 2);
  expect(g).toMatchObject({ phase: "roundEnd", winner: 1, scores: [0, 80], faults: 1 });
  expect(roundSummary(g)).toBe("Bleus gagne 80 points.");
});

test("trois fautes puis vol réussi : l'autre équipe prend tout", () => {
  let g = troisFautes(reveal(designate(partie(), 0), 0));
  expect(g).toMatchObject({ phase: "steal", faults: 3, pot: 40 });
  g = reveal(g, 1);
  expect(g).toMatchObject({ phase: "roundEnd", winner: 1, pot: 70, scores: [0, 70] });
  // Une seule tentative : la manche est close.
  expect(wrong(g)).toBe(g);
});

test("vol raté : la première équipe garde la cagnotte", () => {
  const g = wrong(troisFautes(reveal(designate(partie(), 0), 0)));
  expect(g).toMatchObject({ phase: "roundEnd", winner: 0, pot: 40, scores: [40, 0], faults: 3 });
});

test("réponses restantes révélées sans points, scores conservés ensuite", () => {
  let g = wrong(troisFautes(reveal(designate(partie(), 0), 0)));
  g = reveal(g, 2);
  expect(g.answers).toEqual(["scored", "hidden", "shown"]);
  g = revealRest(g);
  expect(g.answers).toEqual(["scored", "shown", "shown"]);
  expect(g).toMatchObject({ pot: 40, scores: [40, 0] });
  g = nextRound(g);
  expect(g).toMatchObject({
    roundIndex: 1,
    phase: "faceoff",
    control: null,
    faults: 0,
    pot: 0,
    winner: null,
    scores: [40, 0],
    history: [],
  });
  expect(g.answers).toEqual(["hidden", "hidden", "hidden"]);
});

test("annulation : remonte la manche en cours, vol compris, pas la précédente", () => {
  const depart = partie();
  const main = designate(depart, 0);
  const volee = reveal(troisFautes(reveal(main, 0)), 1);
  let g = undo(volee);
  expect(g).toMatchObject({ phase: "steal", pot: 40, scores: [0, 0], winner: null });
  g = undo(g);
  expect(g).toMatchObject({ phase: "play", faults: 2 });
  for (let i = 0; i < 20; i++) g = undo(g);
  expect(g).toEqual(depart);
  const suivante = nextRound(wrong(troisFautes(main)));
  expect(undo(suivante)).toBe(suivante);
});

test("total et égalité sur plusieurs manches, puis résultats", () => {
  let g = wrong(troisFautes(reveal(designate(partie(), 0), 0)));
  g = wrong(troisFautes(reveal(designate(nextRound(g), 1), 0)));
  expect(g.scores).toEqual([40, 40]);
  g = nextRound(g);
  expect(g.phase).toBe("results");
  expect(winners(g)).toEqual([0, 1]);
  expect(undo(g)).toBe(g);
  expect(winners({ ...g, scores: [10, 40] })).toEqual([1]);
});

test("fin anticipée : la cagnotte en cours n'est à personne", () => {
  const g = endGame(reveal(designate(partie(), 0), 0));
  expect(g).toMatchObject({ phase: "results", scores: [0, 0] });
});

test("tirage : aucune répétition, au plus 20 manches", () => {
  for (let essai = 0; essai < 20; essai++) {
    const g = createGame(QUESTIONS, ["A", "B"], 99);
    expect(g.questions).toHaveLength(20);
    expect(new Set(g.questions.map((question) => question.id)).size).toBe(20);
  }
  const cinq = createGame(QUESTIONS, ["A", "B"], 5);
  expect(cinq.questions).toHaveLength(5);
  expect(currentQuestion(cinq)).toBe(cinq.questions[0]);
});

test("données : 20 questions uniques, réponses uniques et points décroissants", () => {
  const unique = (values: string[]) => new Set(values.map((v) => v.toLowerCase())).size;
  expect(QUESTIONS).toHaveLength(20);
  expect(unique(QUESTIONS.map((question) => question.id))).toBe(20);
  expect(unique(QUESTIONS.map((question) => question.text))).toBe(20);
  for (const { id, answers } of QUESTIONS) {
    expect(answers.length, id).toBeGreaterThanOrEqual(5);
    expect(answers.length, id).toBeLessThanOrEqual(8);
    expect(unique(answers.map((a) => a.text)), id).toBe(answers.length);
    answers.forEach((answer, i) => {
      expect(answer.points, id).toBeGreaterThan(0);
      if (i > 0) expect(answer.points, id).toBeLessThan(answers[i - 1].points);
    });
    expect(answers.reduce((sum, a) => sum + a.points, 0), id).toBeLessThanOrEqual(100);
  }
});
