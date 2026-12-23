// Aides personnelles d'une manche : joueurs suspectés, lieux barrés, carte de
// rôle masquée. Elles
// restent sur l'appareil (`localStorage`) et ne sont jamais envoyées au serveur.

export interface Marks {
  suspects: string[];
  crossed: string[];
  /** Carte de rôle masquée. */
  hidden: boolean;
}

export type MarksStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

const PREFIX = 'spyfall:marks:';

export function marksKey(roundId: string, playerId: string): string {
  return `${PREFIX}${roundId}:${playerId}`;
}

/** `null` si le navigateur refuse l'accès au stockage. */
function browserStorage(): MarksStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v) => typeof v === 'string') : [];
}

export function loadMarks(key: string | null, storage = browserStorage()): Marks {
  try {
    const saved = key ? JSON.parse(storage?.getItem(key) ?? 'null') : null;
    return {
      suspects: strings(saved?.suspects),
      crossed: strings(saved?.crossed),
      hidden: saved?.hidden === true,
    };
  } catch {
    return { suspects: [], crossed: [], hidden: false };
  }
}

/** Sans stockage, les repères ne tiennent que jusqu'au rechargement. */
export function saveMarks(key: string, marks: Marks, storage = browserStorage()): void {
  try {
    storage?.setItem(key, JSON.stringify(marks));
  } catch {
    // stockage plein ou refusé
  }
}

/** Efface les repères des autres manches. */
export function pruneMarks(roundId: string, storage = browserStorage()): void {
  try {
    if (!storage) return;
    const stale: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key?.startsWith(PREFIX) && !key.startsWith(`${PREFIX}${roundId}:`)) {
        stale.push(key);
      }
    }
    stale.forEach((key) => storage.removeItem(key));
  } catch {
    // stockage refusé : rien à nettoyer
  }
}
