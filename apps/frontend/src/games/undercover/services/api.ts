// Appels REST d'authentification (création / jointure de session).
//
// Identique au pattern Spyfall : endpoints `/sessions` communs à tous les
// jeux (module `auth/` du backend), pas d'endpoint REST spécifique Undercover
// (contrairement à Spyfall qui expose `/api/spyfall/locations`).

const BASE_URL = import.meta.env.VITE_API_URL || '';

/** Réponse de `POST /sessions/:id/players`. */
export interface JoinResult {
  playerId: string;
  sessionId: string;
}

/** Crée une session vide et renvoie son code (5 caractères). */
export async function createSession(): Promise<string> {
  const res = await fetch(`${BASE_URL}/sessions`, { method: 'POST' });
  if (!res.ok) {
    throw new Error('Impossible de créer la partie. Réessayez.');
  }
  const data: { id: string } = await res.json();
  return data.id;
}

/** Vérifie qu'une session existe avant d'y faire rejoindre un joueur. */
export async function sessionExists(sessionId: string): Promise<boolean> {
  const res = await fetch(`${BASE_URL}/sessions/${sessionId}`);
  return res.ok;
}

/** Crée un joueur dans la session et renvoie son identité. */
export async function joinSession(
  sessionId: string,
  pseudo: string,
  avatar: string,
): Promise<JoinResult> {
  const res = await fetch(`${BASE_URL}/sessions/${sessionId}/players`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pseudo, avatar }),
  });
  if (!res.ok) {
    const body: { message?: string } | null = await res.json().catch(() => null);
    throw new Error(body?.message ?? 'Impossible de rejoindre la partie. Réessayez.');
  }
  // Le endpoint partagé /sessions/:id/players (auth/, commun à tous les jeux)
  // renvoie l'entité Player brute ({ id, pseudo, avatar, sessionId, ... }),
  // pas { playerId, sessionId }.
  const player: { id: string; sessionId: string } = await res.json();
  return { playerId: player.id, sessionId: player.sessionId };
}
