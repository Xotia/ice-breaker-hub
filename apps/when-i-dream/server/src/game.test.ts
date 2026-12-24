/**
 * Unit tests for the full game loop (step 07 — docs/steps/07-full-game-loop.md):
 * advanceRound's round rotation / game-over detection, and rematchGame's reset.
 *
 * Only game.ts's public surface is exercised here (initGame/startRound/advanceRound/
 * rematchGame/clearAllGames) — no socket.io, no HTTP. Room fixtures are built directly as
 * plain objects matching the shared `Room` type.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computeGameRanking, type Player, type Room } from "@when-i-dream/shared";
import {
  advanceRound,
  cancelRound,
  clearAllGames,
  getAssignment,
  initGame,
  markWordFound,
  markWordWrong,
  passWord,
  rematchGame,
  requestNextRound,
  settleRound,
  setWordChecked,
  startNight,
  startRound,
  submitRecount,
  viewFor,
} from "./game.js";
import { config } from "./config.js";
import { bindSocket, clearAllRooms, createRoom, joinRoom, markDisconnected, quitRoom, resumeSession, setNightSeconds, startRoom, sweepRooms } from "./rooms.js";

let roomCodeCounter = 0;
const NIGHT_MS = 120_000;

function makePlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    isHost: i === 0,
    connection: "online",
    graceEndsAt: null,
  }));
}

/** Builds a lobby-shaped room with `playerCount` players and a fresh, test-unique code. */
function makeRoom(playerCount: number): Room {
  roomCodeCounter += 1;
  const players = makePlayers(playerCount);
  return {
    id: `room-${roomCodeCounter}`,
    code: `CODE${roomCodeCounter}`,
    status: "in-progress",
    players,
    nightSeconds: 120,
    dreamerId: null,
    arbiterId: null,
    round: 0,
    readyPlayerIds: [],
    night: null,
    day: null,
    scores: {},
  };
}

/** Draws the first player of the room as first Dreamer. */
const premier = () => 0;

/** Replicates the ROOM_START flow in index.ts: initGame, round = 1, startRound. */
function startGame(room: Room, random = premier): void {
  initGame(room, random);
  room.round = 1;
  startRound(room);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  clearAllGames();
  vi.useRealTimers();
});

/** Lets the hourglass of the current night run out. */
const expire = () => vi.advanceTimersByTime(NIGHT_MS);

describe("advanceRound", () => {
  it("starts the next round when players remain who have not yet been Dreamer", () => {
    const room = makeRoom(5);
    startGame(room);
    expect(room.round).toBe(1);
    expect(room.dreamerId).toBe("p1");

    const assignments = advanceRound(room);

    expect(room.round).toBe(2);
    expect(room.status).toBe("in-progress");
    expect(room.dreamerId).toBe("p2");
    expect(assignments).not.toBeNull();
    expect(assignments?.size).toBeGreaterThan(0);
    expect(assignments?.get("p2")).toEqual({ role: "dreamer" });
  });

  it("ends the game on the round after the last player has dreamed", () => {
    const room = makeRoom(4);
    startGame(room);

    // Drive through rounds 2, 3, 4 (every player becomes Dreamer once for 4 players).
    advanceRound(room);
    advanceRound(room);
    advanceRound(room);
    expect(room.round).toBe(4);
    expect(room.status).toBe("in-progress");

    // One more advance would require a 5th dreamer that doesn't exist -> game over.
    const result = advanceRound(room);

    expect(result).toBeNull();
    expect(room.status).toBe("finished");
    expect(room.dreamerId).toBeNull();
    expect(room.night).toBeNull();
    expect(room.day).toBeNull();
    // round itself is not incremented past the last real round.
    expect(room.round).toBe(4);
  });

  it("every player becomes Dreamer exactly once across a full game", () => {
    const room = makeRoom(6);
    startGame(room);

    const dreamersSeen: string[] = [];
    if (room.dreamerId) dreamersSeen.push(room.dreamerId);

    let result: ReturnType<typeof advanceRound> = new Map();
    while (result !== null) {
      result = advanceRound(room);
      if (room.dreamerId) {
        dreamersSeen.push(room.dreamerId);
      }
    }

    expect(room.status).toBe("finished");
    expect(dreamersSeen).toHaveLength(6);
    expect(new Set(dreamersSeen).size).toBe(6);
    expect(new Set(dreamersSeen)).toEqual(new Set(room.players.map((p) => p.id)));
  });
});

describe("rematchGame", () => {
  it("resets scores and round, and starts a fresh round", () => {
    const room = makeRoom(4);
    startGame(room);
    room.scores = { p1: 7, p2: 3, p3: 5, p4: 0 };
    room.round = 4;
    room.status = "finished";
    room.dreamerId = null;

    const assignments = rematchGame(room, premier);

    expect(room.scores).toEqual({});
    expect(room.round).toBe(1);
    expect(room.status).toBe("in-progress");
    expect(room.dreamerId).toBe("p1");
    expect(assignments.size).toBeGreaterThan(0);
    expect(assignments.get("p1")).toEqual({ role: "dreamer" });
  });

  it("lets a full rematch game run to completion again, rotating the same players", () => {
    const room = makeRoom(4);
    startGame(room);
    advanceRound(room);
    advanceRound(room);
    advanceRound(room);
    advanceRound(room); // game over from the first playthrough
    expect(room.status).toBe("finished");

    rematchGame(room, premier);
    expect(room.status).toBe("in-progress");
    expect(room.round).toBe(1);

    const dreamersSeen: string[] = [room.dreamerId as string];
    let result: ReturnType<typeof advanceRound> = new Map();
    while (result !== null) {
      result = advanceRound(room);
      if (room.dreamerId) dreamersSeen.push(room.dreamerId);
    }

    expect(room.status).toBe("finished");
    expect(new Set(dreamersSeen)).toEqual(new Set(room.players.map((p) => p.id)));
  });
});

describe("premier Rêveur tiré au hasard", () => {
  /** Draws the player at `rank` out of `count` present players. */
  const tirage = (rank: number, count: number) => () => (rank + 0.5) / count;

  /** Dreamer and arbiter of every round, until the game ends. */
  function partie(room: Room) {
    const manches = [[room.dreamerId, room.arbiterId]];
    while (advanceRound(room)) manches.push([room.dreamerId, room.arbiterId]);
    return manches;
  }

  it.each([0, 1, 2, 3])("tirage %i : l'ordre continue en boucle, un tour chacun", (rank) => {
    const room = makeRoom(4);
    startGame(room, tirage(rank, 4));
    const ids = ["p1", "p2", "p3", "p4"];
    const at = (i: number) => ids[(rank + i) % 4];
    expect(partie(room)).toEqual([0, 1, 2, 3].map((i) => [at(i), at(i + 1)]));
    expect(room.round).toBe(4);
  });

  it("par défaut, le tirage vient de Math.random", () => {
    const spy = vi.spyOn(Math, "random").mockReturnValue(0.99);
    const room = makeRoom(5);
    initGame(room);
    spy.mockRestore();
    room.round = 1;
    startRound(room);
    expect(room.dreamerId).toBe("p5");
  });

  it("un joueur parti n'est pas tiré, et l'ordre passe la fin de liste sans lui", () => {
    const room = makeRoom(6);
    player(room, "p1").connection = "left";
    // Cinq présents : le dernier tirage possible est p6, pas un siège vide.
    startGame(room, tirage(4, 5));
    expect(partie(room).map(([dreamer]) => dreamer)).toEqual(["p6", "p2", "p3", "p4", "p5"]);
  });

  it("un joueur qui part avant son tour est sauté, au passage de la fin de liste aussi", () => {
    const room = makeRoom(6);
    startGame(room, tirage(4, 6));
    player(room, "p6").connection = "left";
    player(room, "p1").connection = "left";
    expect(partie(room).map(([dreamer]) => dreamer)).toEqual(["p5", "p2", "p3", "p4"]);
  });

  it("« Rejouer » tire de nouveau", () => {
    const room = makeRoom(4);
    startGame(room, tirage(1, 4));
    partie(room);
    rematchGame(room, tirage(3, 4));
    expect([room.dreamerId, room.arbiterId]).toEqual(["p4", "p1"]);
    expect(partie(room).map(([dreamer]) => dreamer)).toEqual(["p4", "p1", "p2", "p3"]);
  });
});

/** A game of `count` players in its first night: p1 dreams, p2 arbitrates. */
function nightRoom(count = 4): Room {
  const room = makeRoom(count);
  startGame(room);
  startNight(room, () => {});
  return room;
}

const word = (room: Room) => room.night!.wordNumber;
const spiritWord = (room: Room) => {
  const assignment = getAssignment(room.code, "p2")!;
  return "dreamWord" in assignment ? assignment.dreamWord : "";
};
const player = (room: Room, id: string) => room.players.find((p) => p.id === id)!;

/** Plays `found` words then lets the hourglass run out: the next word stays unjudged. */
function dayRoom(found: number): Room {
  const room = nightRoom();
  for (let i = 0; i < found; i++) markWordFound(room, room.arbiterId!, word(room));
  expire();
  return room;
}

describe("manche suivante demandée par l'hôte", () => {
  it("un double appui ne saute pas de Rêveur", () => {
    const room = dayRoom(0);
    submitRecount(room, room.arbiterId!);

    expect(requestNextRound(room, "p1")).toHaveProperty("assignments");
    expect(requestNextRound(room, "p1")).toEqual({ error: expect.any(String) });

    expect(room.round).toBe(2);
    expect(room.dreamerId).toBe("p2");
  });

  it("refusée tant que la manche n'est pas comptée, et à un autre que l'hôte", () => {
    const night = nightRoom();
    expect(requestNextRound(night, "p1")).toHaveProperty("error");
    const day = dayRoom(1);
    expect(requestNextRound(day, "p1")).toHaveProperty("error");
    submitRecount(day, day.arbiterId!);
    expect(requestNextRound(day, "p2")).toHaveProperty("error");
    expect([night.round, day.round]).toEqual([1, 1]);
  });

  it("acceptée après une manche annulée par le départ du Rêveur", () => {
    const room = nightRoom(5);
    player(room, "p1").connection = "left";
    player(room, "p2").isHost = true;
    cancelRound(room);
    expect(requestNextRound(room, "p2")).toHaveProperty("assignments");
    expect(room.round).toBe(2);
  });
});

describe("arbitre", () => {
  it.each([
    ["trouvé", markWordFound, "fairy"],
    ["mauvaise réponse", markWordWrong, "boogeyman"],
    ["passer le mot", passWord, "boogeyman"],
  ] as const)("%s : résout la carte, tire un autre mot, même arbitre", (_, action, side) => {
    const room = nightRoom();
    expect(room.arbiterId).toBe("p2");
    const before = { number: word(room), dreamWord: spiritWord(room) };

    expect(action(room, "p2", word(room))).toEqual(expect.objectContaining({ ok: true }));

    expect(room.night!.resolvedCards).toEqual([{ side }]);
    expect(word(room)).not.toBe(before.number);
    expect(spiritWord(room)).not.toBe(before.dreamWord);
    expect(room.arbiterId).toBe("p2");
  });

  it("garde les boutons toute la nuit, puis coche le récit", () => {
    const room = nightRoom();
    markWordFound(room, "p2", word(room));
    markWordWrong(room, "p2", word(room));
    passWord(room, "p2", word(room));
    expect(room.night!.resolvedCards).toHaveLength(3);
    expire();
    expect(room.arbiterId).toBe("p2");
    expect(setWordChecked(room, "p2", 0, true)).toEqual({ ok: true });
    expect(submitRecount(room, "p2")).toEqual({ ok: true });
  });

  it("change quand le Rêveur change : le joueur qui le suit dans l'ordre", () => {
    const room = nightRoom();
    const seen: (string | null)[] = [];
    for (let round = 1; round <= 4; round++) {
      seen.push(room.arbiterId);
      passWord(room, room.arbiterId!, word(room));
      expire();
      submitRecount(room, room.arbiterId!);
      if (round < 4) {
        advanceRound(room);
        startNight(room, () => {});
      }
    }
    expect(seen).toEqual(["p2", "p3", "p4", "p1"]);
  });

  it("refuse le Rêveur et les autres esprits, sans effet", () => {
    const room = nightRoom();
    for (const id of ["p1", "p3"]) {
      expect(markWordFound(room, id, word(room))).toEqual({ error: expect.any(String) });
    }
    expect(room.night!.resolvedCards).toEqual([]);
    expect(room.arbiterId).toBe("p2");
  });

  it("un double appui du même arbitre ne juge pas deux mots", () => {
    const room = nightRoom();
    const first = word(room);
    markWordFound(room, "p2", first);
    expect(markWordFound(room, "p2", first)).toEqual({ ok: true });
    markWordWrong(room, "p2", first);
    expect(room.night!.resolvedCards).toEqual([{ side: "fairy" }]);
    expect(markWordWrong(room, "p2", word(room))).toEqual(expect.objectContaining({ ok: true }));
    expect(room.night!.resolvedCards).toHaveLength(2);
  });

  it("ignore un numéro d'une manche précédente", () => {
    const room = dayRoom(0);
    const old = word(room);
    submitRecount(room, room.arbiterId!);
    advanceRound(room);
    startNight(room, () => {});
    markWordFound(room, room.arbiterId!, old);
    expect(room.night!.resolvedCards).toEqual([]);
  });

  it.each(["reconnecting", "left"] as const)(
    "%s : le suivant connecté prend le relais et le garde, même si l'arbitre prévu revient",
    (connection) => {
      const room = nightRoom();
      player(room, "p2").connection = connection;
      settleRound(room, () => {});
      expect(room.arbiterId).toBe("p3");

      player(room, "p2").connection = "online";
      settleRound(room, () => {});
      markWordFound(room, "p3", word(room));
      markWordWrong(room, "p3", word(room));
      expect(room.night!.resolvedCards).toHaveLength(2);
      expect(room.arbiterId).toBe("p3");
      expect(markWordFound(room, "p2", word(room))).toEqual({ error: expect.any(String) });

      // Le remplaçant part à son tour : le suivant.
      player(room, "p3").connection = connection;
      settleRound(room, () => {});
      expect(room.arbiterId).toBe("p4");
    },
  );

  it("arbitre prévu absent au début de la manche : le suivant connecté", () => {
    const room = makeRoom(4);
    player(room, "p2").connection = "reconnecting";
    startGame(room);
    expect(room.arbiterId).toBe("p3");
  });

  it("garde l'arbitre quand aucun autre esprit n'est connecté", () => {
    const room = nightRoom();
    for (const p of room.players) p.connection = "reconnecting";
    settleRound(room, () => {});
    expect(room.arbiterId).toBe("p2");
  });
});

describe("mots cachés au Rêveur", () => {
  it("la nuit, ni l'état partagé ni celui du Rêveur ne contiennent de mot", () => {
    const room = nightRoom();
    const first = spiritWord(room);
    markWordFound(room, "p2", word(room));
    for (const state of [room, viewFor(room, "p1")]) {
      expect(JSON.stringify(state)).not.toContain(first);
    }
  });

  it("pendant le récit, le Rêveur ne reçoit ni mots ni coches ; les autres si", () => {
    const room = dayRoom(2);
    setWordChecked(room, room.arbiterId!, 0, true);
    expect(room.day!.fairyWords).toHaveLength(2);

    const dreamer = viewFor(room, "p1");
    expect(dreamer.day!.fairyWords).toEqual([]);
    expect(dreamer.day!.checkedIndexes).toEqual([]);
    for (const fairyWord of room.day!.fairyWords) {
      expect(JSON.stringify(dreamer)).not.toContain(fairyWord);
    }
    expect(dreamer.night!.resolvedCards.filter((c) => c.side === "fairy")).toHaveLength(2);
    expect(viewFor(room, "p2").day!.fairyWords).toHaveLength(2);
    expect(viewFor(room, "p2").day!.checkedIndexes).toEqual([0]);

    submitRecount(room, room.arbiterId!);
    expect(viewFor(room, "p1").day!.fairyWords).toHaveLength(2);
  });
});

describe("historique des mots jugés", () => {
  /** Juge un mot de chaque façon ; renvoie ce qui doit être dans l'historique. */
  function troisDecisions(room: Room) {
    const judged = [];
    for (const [decision, action] of [
      ["found", markWordFound],
      ["wrong", markWordWrong],
      ["pass", passWord],
    ] as const) {
      judged.push({ word: spiritWord(room), decision });
      action(room, "p2", word(room));
    }
    return judged;
  }

  it("la nuit : tous les esprits le reçoivent, dans l'ordre, sans le mot en cours", () => {
    const room = nightRoom();
    expect(viewFor(room, "p3").history).toEqual([]);
    const judged = troisDecisions(room);
    for (const id of ["p2", "p3", "p4"]) {
      expect(viewFor(room, id).history).toEqual(judged);
    }
  });

  it("le Rêveur ne reçoit ni mots ni historique avant les scores", () => {
    const room = nightRoom();
    const judged = troisDecisions(room);
    const rienChezLui = () => {
      const view = viewFor(room, "p1");
      expect(view).not.toHaveProperty("history");
      for (const { word: judgedWord } of judged) {
        expect(JSON.stringify(view)).not.toContain(judgedWord);
      }
    };
    rienChezLui();
    expire();
    expect(room.day!.scored).toBe(false);
    rienChezLui();
    expect(viewFor(room, "p3").history).toHaveLength(3);
    // L'état partagé (accusés de création et d'arrivée) ne le porte jamais.
    expect(room).not.toHaveProperty("history");

    submitRecount(room, room.arbiterId!);
    expect(viewFor(room, "p1").history).toEqual(viewFor(room, "p3").history);
    expect(viewFor(room, "p1").history).toEqual(judged);
  });

  it("un joueur sans rôle dans la manche ne le reçoit pas avant les scores", () => {
    const room = makeRoom(5);
    player(room, "p5").connection = "left";
    startGame(room);
    startNight(room, () => {});
    player(room, "p5").connection = "online";
    troisDecisions(room);
    expect(viewFor(room, "p5")).not.toHaveProperty("history");
  });

  it("repart à zéro à la manche suivante", () => {
    const room = nightRoom();
    troisDecisions(room);
    expire();
    submitRecount(room, room.arbiterId!);
    advanceRound(room);
    expect(viewFor(room, "p3")).not.toHaveProperty("history");
    startNight(room, () => {});
    expect(viewFor(room, "p3").history).toEqual([]);
  });
});

describe("fin du sablier", () => {
  it("le mot affiché et non jugé ne compte pour personne", () => {
    const room = nightRoom();
    markWordFound(room, "p2", word(room));
    passWord(room, "p2", word(room));
    const unjudged = spiritWord(room);
    expire();

    expect(room.night!.resolvedCards).toEqual([{ side: "fairy" }, { side: "boogeyman" }]);
    expect(viewFor(room, "p2").history!.map((h) => h.decision)).toEqual(["found", "pass"]);
    expect(JSON.stringify(viewFor(room, "p2").history)).not.toContain(unjudged);
    expect(room.day!.fairyWords).toHaveLength(1);
    submitRecount(room, "p2");
    for (const score of Object.values(room.day!.roundScores!)) {
      expect(score).toMatchObject({ fairyCount: 1, boogeymanCount: 1 });
    }
  });

  it("un appui juste avant la fin compte", () => {
    const room = nightRoom();
    vi.advanceTimersByTime(NIGHT_MS - 1);
    markWordFound(room, "p2", word(room));
    vi.advanceTimersByTime(1);
    expect(room.night!.ended).toBe(true);
    expect(room.night!.resolvedCards).toEqual([{ side: "fairy" }]);
  });

  it.each([markWordFound, markWordWrong, passWord])(
    "un appui après la fin est ignoré, avant comme après le passage du minuteur (%o)",
    (action) => {
      const room = nightRoom();
      const number = word(room);
      const shown = spiritWord(room);
      // L'heure est passée, le minuteur pas encore exécuté.
      vi.setSystemTime(room.night!.endsAt);
      expect(action(room, "p2", number)).toEqual({ ok: true });
      expect(room.night!.resolvedCards).toEqual([]);
      expect([word(room), spiritWord(room)]).toEqual([number, shown]);

      vi.runOnlyPendingTimers();
      expect(room.night!.ended).toBe(true);
      expect(action(room, "p2", number)).toHaveProperty("error");
      expect(room.night!.resolvedCards).toEqual([]);
      expect(viewFor(room, "p2").history).toEqual([]);
    },
  );

  it("aucun mot jugé : 0 à 0, le récit se valide, seul le Marchand de sable marque", () => {
    const room = nightRoom();
    expire();
    expect(room.day!.fairyWords).toEqual([]);
    expect(submitRecount(room, "p2")).toEqual({ ok: true });
    const scores = Object.values(room.day!.roundScores!);
    expect(scores.length).toBeGreaterThan(0);
    for (const score of scores) {
      expect(score.total).toBe(score.role === "sandman" ? 2 : 0);
      expect(score.bonusApplied).toBe(score.role === "sandman");
    }
  });
});

describe("récit coché par l'arbitre de la nuit", () => {
  it("seul l'arbitre coche et valide, avec un index existant", () => {
    const room = dayRoom(1);
    const arbiter = room.arbiterId!;
    for (const id of ["p1", "p2", "p3", "p4"].filter((id) => id !== arbiter)) {
      expect(setWordChecked(room, id, 0, true)).toEqual({ error: expect.any(String) });
      expect(submitRecount(room, id)).toEqual({ error: expect.any(String) });
    }
    for (const index of [-1, 1, 0.5]) {
      expect(setWordChecked(room, arbiter, index, true)).toEqual({ error: expect.any(String) });
    }
    expect(room.day!.scored).toBe(false);
  });

  it("bonus seulement si toutes les lignes sont cochées, mots en double compris", () => {
    for (const [ticks, bonus] of [[[0, 0], false], [[0, 1], true]] as const) {
      const room = dayRoom(2);
      room.day!.fairyWords = ["lune", "lune"];
      for (const index of ticks) setWordChecked(room, room.arbiterId!, index, true);
      submitRecount(room, room.arbiterId!);
      expect(room.day!.roundScores!.p1!.bonusApplied).toBe(bonus);
    }
  });

  it("décocher retire la coche ; une seconde validation est refusée", () => {
    const room = dayRoom(1);
    setWordChecked(room, room.arbiterId!, 0, true);
    setWordChecked(room, room.arbiterId!, 0, false);
    expect(submitRecount(room, room.arbiterId!)).toEqual({ ok: true });
    expect(room.day!.roundScores!.p1!.bonusApplied).toBe(false);
    expect(submitRecount(room, room.arbiterId!)).toEqual({ error: expect.any(String) });
  });

  it("l'arbitre absent passe le relais, avec les coches", () => {
    const room = dayRoom(1);
    const before = room.arbiterId!;
    setWordChecked(room, before, 0, true);
    player(room, before).connection = "reconnecting";
    settleRound(room, () => {});
    expect(room.arbiterId).not.toBe(before);
    expect(room.day!.checkedIndexes).toEqual([0]);
    expect(submitRecount(room, room.arbiterId!)).toEqual({ ok: true });
  });

  it("plus aucun esprit : la manche est comptée sans attendre", () => {
    const room = dayRoom(1);
    for (const id of ["p2", "p3", "p4"]) player(room, id).connection = "left";
    settleRound(room, () => {});
    expect(room.day!.scored).toBe(true);
  });
});

describe("départs", () => {
  afterEach(() => clearAllRooms());

  /** A real room (sessions included) of four players, game started. */
  function realGame() {
    const host = createRoom("Ana");
    const { room } = host;
    const tokens = [host.token];
    for (const name of ["Ben", "Chloe", "Dan"]) {
      const joined = joinRoom(room.code, name);
      if ("error" in joined) throw new Error(joined.error);
      tokens.push(joined.token);
    }
    startRoom(room.code);
    startGame(room);
    const [ana, ben, chloe, dan] = room.players.map((p) => p.id) as [string, string, string, string];
    return { room, tokens, ana, ben, chloe, dan };
  }

  it("l'hôte-Rêveur quitte en pleine nuit : manche annulée, hôte remplacé, session fermée", () => {
    const { room, tokens, ana, ben } = realGame();
    startNight(room, () => {});
    quitRoom(ana);
    expect(room.day).toMatchObject({ cancelled: true, scored: true, roundScores: {} });
    expect(room.scores).toEqual({});
    expect(player(room, ben).isHost).toBe(true);
    expect(resumeSession(tokens[0]!, "s")).toEqual({ reason: "unknown-session" });
    advanceRound(room);
    // Three players left: the game ends instead of blocking.
    expect(room.status).toBe("finished");
  });

  it("la nuit ne s'arrête pas quand le Rêveur est seulement déconnecté trop longtemps", () => {
    const { room, ana } = realGame();
    startNight(room, () => {});
    bindSocket("s1", room.code, ana);
    markDisconnected("s1");
    sweepRooms(Date.now() + 600_000);
    expect(player(room, ana).connection).toBe("left");
    expect(room.night!.ended).toBe(false);
  });

  it("le dernier joueur pas prêt quitte : la nuit commence", () => {
    const { room, ana, ben, chloe, dan } = realGame();
    room.readyPlayerIds = [ana, ben, chloe];
    quitRoom(dan);
    settleRound(room, () => {});
    expect(room.night).not.toBeNull();
  });

  it("un joueur revenu sans rôle ne bloque pas la manche suivante", () => {
    const room = makeRoom(5);
    startGame(room);
    player(room, "p5").connection = "left";
    advanceRound(room);
    player(room, "p5").connection = "online";
    room.readyPlayerIds = ["p1", "p2", "p3", "p4"];
    settleRound(room, () => {});
    expect(room.night).not.toBeNull();
  });

  it("un Rêveur déjà passé qui part ne fait sauter personne", () => {
    const room = makeRoom(5);
    startGame(room);
    player(room, "p1").connection = "left";
    advanceRound(room);
    expect(room.dreamerId).toBe("p2");
  });

  it("cancelRound ne touche pas à un récit en cours", () => {
    const room = dayRoom(1);
    cancelRound(room);
    expect(room.day!.cancelled).toBe(false);
    expect(room.day!.scored).toBe(false);
  });
});

/** `computeGameRanking` (packages/shared) is the same function GameOverScreen.tsx renders from. */
function computeWinners(room: Room): string[] {
  return computeGameRanking(room).winnerIds;
}

describe("end-of-game tie handling (computeGameRanking, shared with GameOverScreen)", () => {
  it("declares a single winner when one player has strictly the highest score", () => {
    const room = makeRoom(4);
    startGame(room);
    room.scores = { p1: 10, p2: 3, p3: 8, p4: 8 };

    expect(computeWinners(room)).toEqual(["p1"]);
  });

  it("declares joint victory for every player tied at the max score, no tie-break", () => {
    const room = makeRoom(4);
    startGame(room);
    room.scores = { p1: 6, p2: 9, p3: 9, p4: 2 };

    const winners = computeWinners(room);
    expect(winners.sort()).toEqual(["p2", "p3"]);
  });

  it("treats a player missing from scores as 0, per the ?? 0 fallback", () => {
    const room = makeRoom(4);
    startGame(room);
    room.scores = { p1: 0, p2: 0, p3: 0 }; // p4 absent entirely

    const winners = computeWinners(room);
    expect(winners.sort()).toEqual(["p1", "p2", "p3", "p4"]);
  });
});

describe("temps restant joint à la vue", () => {
  afterEach(() => vi.useRealTimers());

  it("la nuit et le délai de reconnexion sont envoyés en durées", () => {
    vi.useFakeTimers();
    const room = nightRoom();
    room.players[1]!.graceEndsAt = Date.now() + 60_000;
    vi.advanceTimersByTime(5_000);

    const view = viewFor(room, "p3");
    expect(view.night!.remainingMs).toBe(NIGHT_MS - 5_000);
    expect(view.players[1]!.graceRemainingMs).toBe(55_000);
    expect(view.players[0]!.graceRemainingMs).toBeUndefined();
    expect(room.night).not.toHaveProperty("remainingMs");
  });
});

describe("durée de la nuit", () => {
  /** Salon de quatre, en salle d'attente, créé par le serveur. */
  function salon() {
    const { room, player: host } = createRoom("Ana");
    const invites = ["Ben", "Chloe", "Dan"].map((name) => {
      const joined = joinRoom(room.code, name);
      if ("error" in joined) throw new Error(joined.error);
      return joined.player;
    });
    return { room, host, invite: invites[0]! };
  }

  /** Lance la nuit du salon et dit combien de temps elle dure. */
  function dureeDeNuit(room: Room): number {
    const debut = Date.now();
    startNight(room, () => {});
    return room.night!.endsAt - debut;
  }

  afterEach(() => {
    config.forcedNightMs = undefined;
  });

  it("vaut 2 minutes par défaut", () => {
    config.forcedNightMs = undefined;
    const { room } = salon();
    expect(room.nightSeconds).toBe(120);
    startRoom(room.code);
    startGame(room);
    expect(dureeDeNuit(room)).toBe(120_000);
  });

  it("se règle par l'hôte, et le sablier la suit", () => {
    config.forcedNightMs = undefined;
    const { room, host } = salon();
    for (const seconds of [60, 90, 120, 180]) {
      expect(setNightSeconds(room, host.id, seconds)).toEqual({ ok: true });
    }
    setNightSeconds(room, host.id, 90);
    startRoom(room.code);
    startGame(room);
    let fini = false;
    startNight(room, () => (fini = true));
    vi.advanceTimersByTime(89_999);
    expect(fini).toBe(false);
    vi.advanceTimersByTime(1);
    expect(fini).toBe(true);
  });

  it("est refusée à un invité, hors des choix, et une fois la partie lancée", () => {
    const { room, host, invite } = salon();
    expect(setNightSeconds(room, invite.id, 60)).toHaveProperty("error");
    for (const valeur of [45, "60", undefined, null, 1e9]) {
      expect(setNightSeconds(room, host.id, valeur)).toHaveProperty("error");
    }
    expect(room.nightSeconds).toBe(120);
    startRoom(room.code);
    expect(setNightSeconds(room, host.id, 60)).toHaveProperty("error");
    room.status = "finished";
    expect(setNightSeconds(room, host.id, 60)).toHaveProperty("error");
    expect(room.nightSeconds).toBe(120);
  });

  it("reste après « Rejouer » et passe au nouvel hôte", () => {
    const { room, host, invite } = salon();
    setNightSeconds(room, host.id, 180);
    quitRoom(host.id);
    expect(room.nightSeconds).toBe(180);
    expect(invite.isHost).toBe(true);
    expect(setNightSeconds(room, invite.id, 60)).toEqual({ ok: true });
    joinRoom(room.code, "Eva");
    startRoom(room.code);
    startGame(room);
    room.status = "finished";
    rematchGame(room, premier);
    expect(room.nightSeconds).toBe(60);
  });

  it("WHEN_I_DREAM_NIGHT_MS impose sa durée", () => {
    config.forcedNightMs = 8000;
    const { room, host } = salon();
    setNightSeconds(room, host.id, 180);
    startRoom(room.code);
    startGame(room);
    expect(dureeDeNuit(room)).toBe(8000);
  });
});
