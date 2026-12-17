import type { RoleAssignment } from "@when-i-dream/shared";

/** Shared FR labels for every role, used by both RoleScreen and DayScreen so the wording
 *  never drifts between the two screens. */
export const ROLE_LABELS: Record<RoleAssignment["role"], string> = {
  dreamer: "Rêveur",
  fairy: "Fée",
  boogeyman: "Croquemitaine",
  sandman: "Marchand de sable",
};
