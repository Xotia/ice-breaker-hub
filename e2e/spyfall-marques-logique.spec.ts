import { expect, test } from "@playwright/test";
import {
  loadMarks,
  marksKey,
  pruneMarks,
  saveMarks,
  type MarksStorage,
} from "../apps/frontend/src/games/spyfall/lib/marks";

function memoire(contenu: Record<string, string> = {}): MarksStorage & { cles: () => string[] } {
  const map = new Map(Object.entries(contenu));
  return {
    getItem: (cle) => map.get(cle) ?? null,
    setItem: (cle, valeur) => void map.set(cle, valeur),
    removeItem: (cle) => void map.delete(cle),
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
    cles: () => [...map.keys()],
  };
}

const VIDE = { suspects: [], crossed: [], hidden: false };

test("repères : relus par manche et par joueur", () => {
  const stockage = memoire();
  const marques = { suspects: ["p2"], crossed: ["Plage"], hidden: true };
  saveMarks(marksKey("r1", "p1"), marques, stockage);
  expect(loadMarks(marksKey("r1", "p1"), stockage)).toEqual(marques);
  expect(loadMarks(marksKey("r2", "p1"), stockage)).toEqual(VIDE);
  expect(loadMarks(marksKey("r1", "p3"), stockage)).toEqual(VIDE);
});

test("repères : le nettoyage ne retire que les autres manches", () => {
  const stockage = memoire({
    [marksKey("r1", "p1")]: "{}",
    [marksKey("r1", "p2")]: "{}",
    [marksKey("r2", "p1")]: "{}",
    playerId: "p1",
  });
  pruneMarks("r2", stockage);
  expect(stockage.cles()).toEqual([marksKey("r2", "p1"), "playerId"]);
});

test("repères : contenu abîmé ou stockage refusé, rien ne casse", () => {
  const cle = marksKey("r1", "p1");
  expect(loadMarks(cle, memoire({ [cle]: "pas du JSON" }))).toEqual(VIDE);
  expect(loadMarks(cle, memoire({ [cle]: '{"suspects":"p2","crossed":[3]}' }))).toEqual(VIDE);
  const refus = (): never => {
    throw new Error("refusé");
  };
  const stockage = { getItem: refus, setItem: refus, removeItem: refus, key: refus, length: 1 };
  expect(loadMarks(cle, stockage)).toEqual(VIDE);
  expect(() => saveMarks(cle, VIDE, stockage)).not.toThrow();
  expect(() => pruneMarks("r1", stockage)).not.toThrow();
  expect(loadMarks(cle, null)).toEqual(VIDE);
});
