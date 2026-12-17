import { useEffect, useState } from "react";

function secondsRemaining(graceEndsAt: number | null): number {
  if (graceEndsAt === null) return 0;
  return Math.max(0, Math.ceil((graceEndsAt - Date.now()) / 1000));
}

/** Live countdown (whole seconds remaining) derived from a server-provided `graceEndsAt`
 *  epoch ms — same "server stays authoritative" pattern as NightScreen's hourglass timer.
 *  Returns 0 once expired or when there's no active grace period. */
export function useGraceCountdown(graceEndsAt: number | null): number {
  const [remaining, setRemaining] = useState(() => secondsRemaining(graceEndsAt));

  useEffect(() => {
    setRemaining(secondsRemaining(graceEndsAt));
    if (graceEndsAt === null) return;
    const interval = setInterval(() => {
      setRemaining(secondsRemaining(graceEndsAt));
    }, 250);
    return () => clearInterval(interval);
  }, [graceEndsAt]);

  return remaining;
}
