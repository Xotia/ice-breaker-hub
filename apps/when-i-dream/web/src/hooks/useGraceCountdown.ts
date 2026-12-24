import type { Player } from "@when-i-dream/shared";
import { useDeadline, useMsLeft } from "./useDeadline";

/** Whole seconds left in a player's reconnection grace period, counted from the reception of
 *  the room that carried it. 0 once expired (or if the player isn't reconnecting). */
export function useGraceCountdown(player: Player): number {
  return Math.ceil(useMsLeft(useDeadline(player, player.graceRemainingMs)) / 1000);
}
