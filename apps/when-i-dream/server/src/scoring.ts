/**
 * Pure round-scoring logic (step 06 — Day phase & scoring), separated from game.ts so the
 * point calculation stays testable in isolation. All point values come from
 * getScoringConfig() (docs/rules/data/spirit-cards.json) — never hardcoded here.
 */
import type { RoleAssignment, RoundScoreBreakdown } from "@when-i-dream/shared";
import { getScoringConfig } from "./content.js";

/**
 * Computes each player's round score breakdown from their role and the round's fairy/boogeyman
 * card counts.
 *
 * Design decision: the Rêveur/Marchand de sable "all cited" bonus only applies when
 * `fairyCount > 0`. A round with zero côté-Fée cards never grants that bonus, even though the
 * recount's citedCount is trivially "complete" (0 cited === 0 fairyWords).
 */
export function computeRoundScores(
  assignments: Map<string, RoleAssignment>,
  fairyCount: number,
  boogeymanCount: number,
  allRecounted: boolean,
): Record<string, RoundScoreBreakdown> {
  const scoring = getScoringConfig();
  const dreamerBonusApplies = allRecounted && fairyCount > 0;
  const sandmanConditionMet = fairyCount === boogeymanCount;

  const result: Record<string, RoundScoreBreakdown> = {};

  for (const [playerId, assignment] of assignments) {
    result[playerId] = computeOneScore(assignment.role, fairyCount, boogeymanCount, {
      dreamerBonusApplies,
      sandmanConditionMet,
      scoring,
    });
  }

  return result;
}

function computeOneScore(
  role: RoleAssignment["role"],
  fairyCount: number,
  boogeymanCount: number,
  ctx: {
    dreamerBonusApplies: boolean;
    sandmanConditionMet: boolean;
    scoring: ReturnType<typeof getScoringConfig>;
  },
): RoundScoreBreakdown {
  const { dreamerBonusApplies, sandmanConditionMet, scoring } = ctx;

  switch (role) {
    case "dreamer": {
      const basePoints = fairyCount * scoring.dreamer.pointsPerFairySideCard;
      const bonusPoints = dreamerBonusApplies
        ? scoring.dreamer.bonusIfAllFairySideElementsRecounted
        : 0;
      return {
        role,
        fairyCount,
        boogeymanCount,
        basePoints,
        bonusPoints,
        total: basePoints + bonusPoints,
        bonusApplied: dreamerBonusApplies,
      };
    }
    case "fairy": {
      const basePoints = fairyCount * scoring.fairy.pointsPerFairySideCard;
      return {
        role,
        fairyCount,
        boogeymanCount,
        basePoints,
        bonusPoints: 0,
        total: basePoints,
        bonusApplied: false,
      };
    }
    case "boogeyman": {
      const basePoints = boogeymanCount * scoring.boogeyman.pointsPerBoogeymanSideCard;
      return {
        role,
        fairyCount,
        boogeymanCount,
        basePoints,
        bonusPoints: 0,
        total: basePoints,
        bonusApplied: false,
      };
    }
    case "sandman": {
      if (!sandmanConditionMet) {
        return {
          role,
          fairyCount,
          boogeymanCount,
          basePoints: 0,
          bonusPoints: 0,
          total: scoring.sandman.pointsIfConditionNotMet,
          bonusApplied: false,
        };
      }
      const basePoints = fairyCount * scoring.sandman.pointsPerFairySideCardIfConditionMet;
      const bonusPoints = scoring.sandman.bonusIfConditionMet;
      return {
        role,
        fairyCount,
        boogeymanCount,
        basePoints,
        bonusPoints,
        total: basePoints + bonusPoints,
        bonusApplied: true,
      };
    }
  }
}
