import { useEffect, useRef } from "react";
import type { Room } from "@when-i-dream/shared";
import { playDing, playTick } from "../../../../frontend/src/lib/chrono";
import { DING_MAX_LATE_MS, msLeft, type Deadline } from "../../../../frontend/src/lib/deadline";
import { useDeadline, useMsLeft } from "./useDeadline";
import { useSocketConnection } from "./useSocketConnection";

/**
 * Hourglass sounds, on the arbiter's phone only: everyone is in the same room, and several
 * phones ticking out of step would be a cacophony. The sound follows a change of arbiter.
 */
export function useNightSounds(room: Room | null, myId: string | null): void {
  const connected = useSocketConnection();
  const night = room?.status === "in-progress" && !room.day ? room.night : null;
  const deadline = useDeadline(night, night?.remainingMs);
  const arbiter = myId !== null && room?.arbiterId === myId;
  const ticking = connected && arbiter && night?.ended === false;

  const seconds = Math.ceil(useMsLeft(ticking ? deadline : null) / 1000);
  useEffect(() => {
    if (seconds > 0) playTick(seconds <= 10);
  }, [seconds]);

  const running = useRef<Deadline | null>(null);
  useEffect(() => {
    if (ticking) {
      running.current = deadline;
      return;
    }
    const ran = running.current;
    running.current = null;
    // The night is over because the time ran out, not because the Dreamer quit.
    const timeUp = room?.day && !room.day.cancelled;
    if (ran && connected && arbiter && timeUp && msLeft(ran) > -DING_MAX_LATE_MS) {
      playDing();
    }
  }, [ticking, deadline, room, connected, arbiter]);
}
