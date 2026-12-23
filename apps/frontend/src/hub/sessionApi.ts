// Création et jointure de session, communes à tous les jeux en réseau.

import type { GameId } from './games';

/** Réponse de `POST /sessions/:id/players`. */
export interface JoinResult {
  playerId: string;
  sessionId: string;
}

/** Crée une session vide pour ce jeu et renvoie son code (5 caractères). */
export async function createSession(game: GameId): Promise<string> {
  const res = await fetch('/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ game }),
  });
  if (!res.ok) {
    throw new Error('Impossible de créer la partie. Réessayez.');
  }
  const data: { id: string } = await res.json();
  return data.id;
}

/** Jeu d'une session (`null` s'il n'est pas connu), ou `null` si elle n'existe pas. */
export async function findSession(sessionId: string): Promise<{ game: GameId | null } | null> {
  const res = await fetch(`/sessions/${sessionId}`);
  if (!res.ok) return null;
  const session: { game: GameId | null } = await res.json();
  return { game: session.game };
}

/** Vérifie qu'une session existe avant d'y faire rejoindre un joueur. */
export async function sessionExists(sessionId: string): Promise<boolean> {
  const res = await fetch(`/sessions/${sessionId}`);
  return res.ok;
}

/** Crée un joueur dans la session et renvoie son identité. */
export async function joinSession(
  sessionId: string,
  pseudo: string,
  avatar: string,
): Promise<JoinResult> {
  const res = await fetch(`/sessions/${sessionId}/players`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pseudo, avatar }),
  });
  if (!res.ok) {
    const body: { message?: string } | null = await res.json().catch(() => null);
    throw new Error(body?.message ?? 'Impossible de rejoindre la partie. Réessayez.');
  }
  const player: { id: string; sessionId: string } = await res.json();
  return { playerId: player.id, sessionId: player.sessionId };
}
