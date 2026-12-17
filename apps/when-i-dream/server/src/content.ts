/**
 * Static game content (spirit role distribution, dream word pool) loaded
 * once at module load from apps/when-i-dream/server/data (see RULES.md at
 * apps/when-i-dream for the rules these files implement; see the $comment
 * fields of the JSON files).
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// server/src (or server/dist) -> server/data, the same from source and compiled.
const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), "../data");

interface SpiritDistribution {
  fairy: number;
  boogeyman: number;
  sandman: number;
}

/** Scoring config shape, mirroring docs/rules/data/spirit-cards.json's "scoring" block exactly —
 *  the sole source of truth for point values (see RULES.md "Scoring"). */
export interface ScoringConfig {
  dreamer: {
    pointsPerFairySideCard: number;
    bonusIfAllFairySideElementsRecounted: number;
  };
  fairy: {
    pointsPerFairySideCard: number;
  };
  boogeyman: {
    pointsPerBoogeymanSideCard: number;
  };
  sandman: {
    condition: string;
    pointsPerFairySideCardIfConditionMet: number;
    bonusIfConditionMet: number;
    pointsIfConditionNotMet: number;
  };
}

interface SpiritCardsData {
  distributionByPlayerCount: Record<string, SpiritDistribution>;
  scoring: ScoringConfig;
}

interface DreamElement {
  id: string;
  word: string;
  category: string;
  difficulty: string;
}

interface DreamCardsData {
  elements: DreamElement[];
}

function readJson<T>(fileName: string): T {
  return JSON.parse(readFileSync(join(DATA_DIR, fileName), "utf-8")) as T;
}

const spiritCards = readJson<SpiritCardsData>("spirit-cards.json");
const dreamCards = readJson<DreamCardsData>("dream-cards.json");

/**
 * Spirit role distribution for a given player count. Only 4-10 is
 * supported: MIN_PLAYERS/MAX_PLAYERS already cap players at that range, so
 * the >10 extrapolation formula documented in spirit-cards.json is dead
 * code here and intentionally not implemented.
 */
export function getSpiritDistribution(playerCount: number): SpiritDistribution {
  const distribution = spiritCards.distributionByPlayerCount[String(playerCount)];
  if (!distribution) {
    throw new Error(`No spirit card distribution defined for ${playerCount} players.`);
  }
  return distribution;
}

/** Round scoring point values, read from spirit-cards.json — never hardcoded elsewhere. */
export function getScoringConfig(): ScoringConfig {
  return spiritCards.scoring;
}

/**
 * Picks a random dream element not in `excludeIds`. If every element has
 * already been used, the exclusion is ignored for this draw (pool
 * exhausted, effectively reshuffling).
 */
export function drawDreamCard(excludeIds: ReadonlySet<string>): { id: string; word: string } {
  const available = dreamCards.elements.filter((el) => !excludeIds.has(el.id));
  const pool = available.length > 0 ? available : dreamCards.elements;
  const picked = pool[Math.floor(Math.random() * pool.length)];
  if (!picked) {
    throw new Error("Dream card pool is empty.");
  }
  return { id: picked.id, word: picked.word };
}
