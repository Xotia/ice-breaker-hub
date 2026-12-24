import { useEffect, useMemo, useState } from "react";
import { deadlineIn, msLeft, type Deadline } from "../../../../frontend/src/lib/deadline";

/** Deadline counted from the reception of `source`, the object that carried `remainingMs`. */
export function useDeadline(source: object | null | undefined, remainingMs: number | undefined) {
  return useMemo(
    () => (remainingMs === undefined ? null : deadlineIn(remainingMs)),
    [source, remainingMs],
  );
}

/** Time left (ms, never negative), refreshed four times a second. */
export function useMsLeft(deadline: Deadline | null): number {
  const [, setNow] = useState(0);
  useEffect(() => {
    if (!deadline) return;
    const interval = setInterval(() => setNow((n) => n + 1), 250);
    return () => clearInterval(interval);
  }, [deadline]);
  return deadline ? Math.max(0, msLeft(deadline)) : 0;
}
