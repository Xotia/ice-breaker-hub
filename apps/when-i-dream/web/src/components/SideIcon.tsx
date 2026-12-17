import type { RoleAssignment } from "@when-i-dream/shared";

interface SideIconProps {
  side: Extract<RoleAssignment["role"], "fairy" | "boogeyman">;
  className?: string;
}

/**
 * Non-color side marker (WCAG 1.4.1 — use of color): a star for the Fairy side, a crescent
 * moon for the Boogeyman side, so the fairy/boogeyman distinction never relies on the
 * yellow/blue background alone. Purely decorative — the text label placed next to it always
 * carries the meaning, hence aria-hidden.
 */
export function SideIcon({ side, className }: SideIconProps) {
  const classes = className ? `side-icon ${className}` : "side-icon";

  if (side === "fairy") {
    return (
      <svg
        className={classes}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M12 1.5l2.6 6.9 7.4.6-5.6 4.8 1.8 7.2L12 17l-6.2 4 1.8-7.2-5.6-4.8 7.4-.6z" />
      </svg>
    );
  }

  return (
    <svg
      className={classes}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M14.8 2.1a10 10 0 1 0 7.1 16.8A8.6 8.6 0 0 1 14.8 2.1z" />
    </svg>
  );
}
