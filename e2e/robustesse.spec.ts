import { spawn, type ChildProcess } from "node:child_process";
import { expect, test } from "@playwright/test";
import { io, type Socket } from "socket.io-client";

// Messages hostiles contre un serveur lancé pour ce fichier : s'il tombait, le
// serveur partagé du reste de la suite ne serait pas touché.

const BASE = "http://127.0.0.1:3102";

let serveur: ChildProcess;
let journal = "";
const sockets: Socket[] = [];

test.beforeAll(async () => {
  serveur = spawn("node", ["apps/backend/dist/main.js"], {
    env: { ...process.env, PORT: "3102", DATABASE_PATH: ":memory:", PUBLIC_ACCESS_KEY: "" },
    stdio: ["ignore", "ignore", "pipe"],
  });
  serveur.stderr!.on("data", (chunk) => (journal += chunk));
  await expect.poll(() => vivant(), { timeout: 30_000 }).toBe(true);
});

test.afterAll(() => {
  for (const socket of sockets) socket.disconnect();
  serveur.kill();
});

const vivant = () =>
  fetch(`${BASE}/health`).then(
    (res) => res.ok && serveur.exitCode === null,
    () => false,
  );

async function connecter(namespace = "", path = "/socket.io"): Promise<Socket> {
  const socket = io(`${BASE}${namespace}`, { path, transports: ["websocket"], reconnection: false });
  sockets.push(socket);
  await new Promise<void>((resolve) => socket.on("connect", resolve));
  return socket;
}

const reveur = () => connecter("", "/when-i-dream/socket.io");
const demander = (socket: Socket, event: string, ...args: unknown[]) =>
  socket.timeout(5_000).emitWithAck(event, ...args);

test("When I Dream : messages mal formés ou sans accusé, le serveur survit", async () => {
  const socket = await reveur();
  const evenements = [
    "room:create", "room:join", "session:resume", "room:leave", "room:start",
    "player:ready", "night:pass", "night:mark-found", "night:mark-wrong",
    "day:check", "day:recount-submit", "room:next-round", "room:rematch", "room:force-drop",
  ];
  const charges = [[], [null], [{ name: 1 }], [{ code: 1 }], [{ name: "a", code: 1 }], [{ token: {} }], [{ wordNumber: {}, index: "0" }]];
  for (const event of evenements) {
    for (const args of charges) socket.emit(event, ...args);
  }
  expect((await demander(socket, "room:create", { name: 1 })).error).toBeTruthy();
  expect((await demander(socket, "room:join", { code: 1 })).error).toBeTruthy();
  expect(await vivant()).toBe(true);
});

test("When I Dream : « player:ready » et « room:rematch » en salle d'attente", async () => {
  const socket = await reveur();
  await demander(socket, "room:create", { name: "Ana" });
  expect((await demander(socket, "player:ready")).error).toBeTruthy();
  expect((await demander(socket, "room:rematch")).error).toBe("La partie n'est pas terminée.");
  expect(await vivant()).toBe(true);
});

test("Faux-Culte : un identifiant de session mal formé au buzz, le serveur survit", async () => {
  const poster = async (url: string, body?: object) => {
    const res = await fetch(`${BASE}${url}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    return res.json();
  };
  const sessionId: string = (await poster("/sessions")).id;
  const playerId: string = (await poster(`/sessions/${sessionId}/players`, { pseudo: "Ana", avatar: "a" })).id;
  const socket = await connecter("/fauxculte");
  const recevoir = (event: string) => new Promise<any>((resolve) => socket.once(event, resolve));

  const rejoint = recevoir("game-state-sync");
  socket.emit("join-session", { sessionId, playerId });
  await rejoint;
  const lancee = recevoir("game-started");
  socket.emit("game-start", { sessionId, playerId });
  const gameId: string = (await lancee).game.id;
  const revelee = recevoir("card-revealed");
  socket.emit("reveal-card", { sessionId, playerId, gameId });
  const turnId: string = (await revelee).turn.id;

  // Le rejet survient à la fin du délai de réponse (15 s).
  socket.emit("buzz", { sessionId: { a: 1 }, playerId, gameId, turnId });
  await expect.poll(() => journal, { timeout: 25_000 }).toContain("Faux-Culte, minuteur");
  expect(await vivant()).toBe(true);
});
