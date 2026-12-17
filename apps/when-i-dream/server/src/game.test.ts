/**
 * Unit tests for the full game loop (step 07 — docs/steps/07-full-game-loop.md):
 * advanceRound's round rotation / game-over detection, and rematchGame's reset.
 *
 * Only game.ts's public surface is exercised here (initGame/startRound/advanceRound/
 * rematchGame/clearAllGames) — no socket.io, no HTTP. Room fixtures are built directly as
 * plain objects matching the shared `Room` type.
 */
import { afterEach, describe, expect, it } from "vitest";
import { computeGameRanking, type Player, type Room } from "@when-i-dream/shared";
import {
  advanceRound,
  clearAllGames,
  initGame,
  markWordFound,
  markWordWrong,
  passWord,
  rematchGame,
  startNight,
  startRound,
  submitRecount,
} from "./game.js";

let roomCodeCounter = 0;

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
    dreamerId: null,
    round: 0,
    readyPlayerIds: [],
    night: null,
    day: null,
    scores: {},
  };
}

/** Replicates the ROOM_START flow in index.ts: initGame, round = 1, startRound. */
function startGame(room: Room): void {
  initGame(room);
  room.round = 1;
  startRound(room);
}

afterEach(() => {
  clearAllGames();
});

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

    const assignments = rematchGame(room);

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

    rematchGame(room);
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

/** Starts Night for an already-started game and returns the id of the currently active spirit
 *  (first entry of the round's spirit order), plus a non-dreamer id usable to call
 *  markWordFound/markWordWrong (any non-dreamer works for those two, per game.ts). */
function startNightPhase(room: Room): { activeSpiritId: string } {
  startNight(room, () => {});
  const activeSpiritId = room.night?.activeSpiritId;
  if (!activeSpiritId) throw new Error("startNight did not populate room.night.");
  return { activeSpiritId };
}

describe("passWord", () => {
  it("resolves the current card côté Croquemitaine, draws a new word, and rotates the turn", () => {
    const room = makeRoom(4); // 1 dreamer + 3 spirits, so there's always a "next" spirit.
    startGame(room);
    const { activeSpiritId } = startNightPhase(room);

    const result = passWord(room, activeSpiritId);

    expect(result).toEqual(
      expect.objectContaining({ ok: true, updatedAssignments: expect.any(Map) }),
    );
    expect(room.night?.resolvedCards).toHaveLength(1);
    expect(room.night?.resolvedCards[0]?.side).toBe("boogeyman");
    // The turn moved on to a different spirit — no penalty, but the round did advance.
    expect(room.night?.activeSpiritId).not.toBe(activeSpiritId);
    expect(room.night?.ended).toBe(false);
  });
});

describe("markWordFound", () => {
  it("resolves the current card côté Fée without rotating the turn", () => {
    const room = makeRoom(4);
    startGame(room);
    const { activeSpiritId } = startNightPhase(room);

    const result = markWordFound(room, activeSpiritId);

    expect(result).toEqual(
      expect.objectContaining({ ok: true, updatedAssignments: expect.any(Map) }),
    );
    expect(room.night?.resolvedCards).toHaveLength(1);
    expect(room.night?.resolvedCards[0]?.side).toBe("fairy");
    expect(room.night?.activeSpiritId).toBe(activeSpiritId);
  });

  it("rejects the Dreamer reporting their own answer", () => {
    const room = makeRoom(4);
    startGame(room);
    startNightPhase(room);

    const result = markWordFound(room, room.dreamerId as string);

    expect(result).toEqual({ error: expect.any(String) });
    expect(room.night?.resolvedCards).toHaveLength(0);
  });
});

describe("markWordWrong", () => {
  it("resolves the current card côté Croquemitaine without rotating the turn", () => {
    const room = makeRoom(4);
    startGame(room);
    const { activeSpiritId } = startNightPhase(room);

    const result = markWordWrong(room, activeSpiritId);

    expect(result).toEqual(
      expect.objectContaining({ ok: true, updatedAssignments: expect.any(Map) }),
    );
    expect(room.night?.resolvedCards).toHaveLength(1);
    expect(room.night?.resolvedCards[0]?.side).toBe("boogeyman");
    expect(room.night?.activeSpiritId).toBe(activeSpiritId);
  });
});

describe("submitRecount", () => {
  /** Drives a room through Night far enough to land exactly one card côté Fée, then ends
   *  Night (mirroring the real hourglass expiry) so `room.day.fairyWords` has length 1. */
  function driveToDayWithOneFairyWord(): Room {
    const room = makeRoom(4);
    startGame(room);
    const { activeSpiritId } = startNightPhase(room);
    markWordFound(room, activeSpiritId);
    // Fast-forward the hourglass so the next resolution ends Night instead of drawing another
    // card (see resolveActiveCard's `Date.now() >= room.night.endsAt` branch). The side/outcome
    // of this second resolution doesn't matter — only that it finalizes Night and builds
    // room.day without adding another côté-Fée word.
    if (room.night) {
      room.night.endsAt = Date.now() - 1;
    }
    markWordWrong(room, activeSpiritId);
    if (!room.day) throw new Error("Night did not finalize into a Day state.");
    return room;
  }

  it("rejects a non-integer or out-of-range citedCount", () => {
    const room = driveToDayWithOneFairyWord();
    expect(room.day?.fairyWords).toHaveLength(1);

    const tooHigh = submitRecount(room, room.dreamerId as string, 2);
    expect(tooHigh).toEqual({ error: expect.any(String) });

    const negative = submitRecount(room, room.dreamerId as string, -1);
    expect(negative).toEqual({ error: expect.any(String) });

    const nonInteger = submitRecount(room, room.dreamerId as string, 0.5);
    expect(nonInteger).toEqual({ error: expect.any(String) });

    // None of the rejected attempts should have scored the round.
    expect(room.day?.scored).toBe(false);
  });

  it("applies the dreamer bonus only when citedCount matches fairyWords.length exactly", () => {
    const roomAllCited = driveToDayWithOneFairyWord();
    const dreamerId = roomAllCited.dreamerId as string;

    const result = submitRecount(roomAllCited, dreamerId, 1);

    expect(result).toEqual({ ok: true });
    expect(roomAllCited.day?.scored).toBe(true);
    expect(roomAllCited.day?.roundScores?.[dreamerId]?.bonusApplied).toBe(true);
  });

  it("withholds the dreamer bonus when citedCount is short of fairyWords.length", () => {
    const roomUndercited = driveToDayWithOneFairyWord();
    const dreamerId = roomUndercited.dreamerId as string;

    const result = submitRecount(roomUndercited, dreamerId, 0);

    expect(result).toEqual({ ok: true });
    expect(roomUndercited.day?.scored).toBe(true);
    expect(roomUndercited.day?.roundScores?.[dreamerId]?.bonusApplied).toBe(false);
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
