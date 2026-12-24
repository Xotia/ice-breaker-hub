import { expect, test } from "@playwright/test";
import { deadlineIn, msLeft, secondsLeft } from "../apps/frontend/src/lib/deadline";

// Échéance comptée depuis la réception : aucune heure absolue n'intervient.
const vraie = { wall: Date.now, mono: performance.now.bind(performance) };
let wall = 0;
let mono = 0;

test.beforeEach(() => {
  [wall, mono] = [5_000_000, 100];
  Date.now = () => wall;
  performance.now = () => mono;
});
test.afterEach(() => {
  Date.now = vraie.wall;
  performance.now = vraie.mono;
});

function avancer(wallMs: number, monoMs: number): void {
  wall += wallMs;
  mono += monoMs;
}

test("le temps restant descend, puis le chrono reste à zéro", () => {
  const echeance = deadlineIn(45_000);
  avancer(10_000, 10_000);
  expect(msLeft(echeance)).toBe(35_000);
  expect(secondsLeft(echeance)).toBe(35);
  avancer(40_000, 40_000);
  expect(msLeft(echeance)).toBe(-5_000);
  expect(secondsLeft(echeance)).toBe(0);
});

test("veille qui fige l'horloge monotone : l'horloge murale fait foi", () => {
  const echeance = deadlineIn(45_000);
  avancer(30_000, 0);
  expect(msLeft(echeance)).toBe(15_000);
});

test("horloge du téléphone reculée en cours de route : sans effet", () => {
  const echeance = deadlineIn(45_000);
  avancer(-240_000, 10_000);
  expect(msLeft(echeance)).toBe(35_000);
});
