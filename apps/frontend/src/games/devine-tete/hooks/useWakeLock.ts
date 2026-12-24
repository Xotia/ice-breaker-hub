import { useEffect, useState } from "react";

/**
 * Garde l'écran allumé tant que la page est affichée. Rend `true` quand le
 * téléphone ne le permet pas : l'API n'existe qu'en `https` (ou `localhost`),
 * et un mode économie d'énergie peut la refuser.
 */
export function useWakeLock(): boolean {
  const [refused, setRefused] = useState(() => !("wakeLock" in navigator));

  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let gone = false;

    async function request() {
      // Le verrou tombe quand la page est masquée : on le redemande au retour.
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (gone) void next.release();
        else {
          void sentinel?.release();
          sentinel = next;
          setRefused(false);
        }
      } catch {
        if (!gone) setRefused(true);
      }
    }

    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", request);
      void sentinel?.release();
    };
  }, []);

  return refused;
}
