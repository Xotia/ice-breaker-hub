/** Journal des connexions : code de partie, identifiant du joueur, jamais de pseudo ni de mot. */
import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { io, type Socket } from "socket.io-client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  EMPTY_ROOM_TTL_MS,
  SOCKET_EVENTS,
  type RoomAck,
  type SessionResumeAck,
} from "@when-i-dream/shared";
import { getRoom, sweepRooms } from "./rooms.js";
import { attachWhenIDream, type JournalEntry } from "./server.js";

const entries: JournalEntry[] = [];
const sockets: Socket[] = [];
let http: HttpServer;
let url: string;

beforeAll(async () => {
  http = createServer();
  attachWhenIDream(http, (entry) => entries.push(entry));
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});

afterAll(() => {
  for (const socket of sockets) socket.disconnect();
  http.closeAllConnections();
  http.close();
});

function connect(): Socket {
  const socket = io(url, { path: "/when-i-dream/socket.io", transports: ["websocket"] });
  sockets.push(socket);
  return socket;
}

const ask = <T>(socket: Socket, event: string, ...args: unknown[]) =>
  new Promise<T>((resolve) => socket.emit(event, ...args, resolve));

describe("journal", () => {
  it("nomme la partie aux connexions, départs, manches, coupures et erreurs", async () => {
    const host = connect();
    const created = await ask<RoomAck>(host, SOCKET_EVENTS.ROOM_CREATE, { name: "Secretine" });
    if ("error" in created) throw new Error(created.error);
    const { code } = created.room;
    const guests = [];
    for (const name of ["Ben", "Chloe", "Dan", "Eva"]) {
      const socket = connect();
      await ask(socket, SOCKET_EVENTS.ROOM_JOIN, { code, name });
      guests.push(socket);
    }
    // Refus normal : rien au journal.
    await ask(guests[0]!, SOCKET_EVENTS.ROOM_START);
    await ask(host, SOCKET_EVENTS.ROOM_START);
    await ask(guests[3]!, SOCKET_EVENTS.ROOM_LEAVE);
    // Message mal formé : le gestionnaire lève.
    await ask(host, SOCKET_EVENTS.ROOM_JOIN, { code: 12, name: "Secretine" });
    guests[0]!.disconnect();
    await vi.waitFor(() => expect(entries.map((e) => e.event)).toContain("coupure"));

    expect(entries.map((e) => `${e.level} ${e.event}`)).toEqual([
      ...Array<string>(5).fill("info connexion"),
      "info manche",
      "info départ",
      "erreur room:join",
      "info coupure",
    ]);
    expect(new Set(entries.map((e) => e.code))).toEqual(new Set([code]));
    expect(entries.every((e) => e.playerId)).toBe(true);
    expect(entries[7]!.error).toBeInstanceOf(TypeError);
    expect(JSON.stringify(entries)).not.toContain("Secretine");
  });
});

async function create(socket: Socket, name = "Ana") {
  const ack = await ask<RoomAck>(socket, SOCKET_EVENTS.ROOM_CREATE, { name });
  if ("error" in ack) throw new Error(ack.error);
  return ack;
}

describe("entrée dans une salle", () => {
  it("limite le pseudo à 20 caractères, à la création et à la jointure", async () => {
    const host = connect();
    const tooLong = { error: "Le pseudo est limité à 20 caractères." };
    expect(await ask(host, SOCKET_EVENTS.ROOM_CREATE, { name: "a".repeat(21) })).toEqual(tooLong);
    // 10 emoji = 20 unités UTF-16, comme `maxLength` les compte.
    const { room } = await create(host, "🦊".repeat(10));
    const join = { code: room.code, name: "🦊".repeat(11) };
    expect(await ask(connect(), SOCKET_EVENTS.ROOM_JOIN, join)).toEqual(tooLong);
  });

  it("refuse une seconde salle tant que la première n'est pas quittée", async () => {
    const other = await create(connect());
    const socket = connect();
    const { room } = await create(socket);
    const refused = { error: "Vous êtes déjà dans une partie : quittez-la d'abord." };
    expect(await ask(socket, SOCKET_EVENTS.ROOM_CREATE, { name: "Ana" })).toEqual(refused);
    const join = { code: other.room.code, name: "Ana" };
    expect(await ask(socket, SOCKET_EVENTS.ROOM_JOIN, join)).toEqual(refused);

    await ask(socket, SOCKET_EVENTS.ROOM_LEAVE);
    expect(getRoom(room.code)).toBeUndefined();
    const again = await create(socket);
    await ask(socket, SOCKET_EVENTS.ROOM_LEAVE);
    expect(getRoom(again.room.code)).toBeUndefined();
    expect(await ask(socket, SOCKET_EVENTS.ROOM_JOIN, join)).toHaveProperty("room");
  });

  it("balaie la salle qu'une connexion abandonne en reprenant une autre session", async () => {
    const target = await create(connect());
    const socket = connect();
    const { room } = await create(socket);
    const resumed = await ask<SessionResumeAck>(socket, SOCKET_EVENTS.SESSION_RESUME, {
      token: target.sessionToken,
    });
    expect(resumed).toHaveProperty("playerId", target.playerId);
    expect(getRoom(room.code)!.players[0]!.connection).toBe("reconnecting");

    // Fin du délai de grâce en salle d'attente : la salle, vide, disparaît.
    sweepRooms(Date.now() + EMPTY_ROOM_TTL_MS);
    expect(getRoom(room.code)).toBeUndefined();
  });

  it("coupe une connexion qui envoie un message démesuré", async () => {
    const socket = connect();
    await create(socket);
    const cut = new Promise<string>((resolve) => socket.once("disconnect", resolve));
    socket.emit(SOCKET_EVENTS.ROOM_JOIN, { code: "ABCDE", name: "a".repeat(20_000) }, () => {});
    expect(await cut).toBeTruthy();
  });
});
