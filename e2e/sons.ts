// Faux AudioContext commun aux tests des jeux à chrono.
import type { Page } from "@playwright/test";

/** Remplace AudioContext par un faux qui enregistre chaque note jouée. */
export async function espionnerSons(page: Page): Promise<() => Promise<Son[]>> {
  await page.addInitScript(() => {
    const sons: Son[] = [];
    (window as unknown as { __sons: Son[] }).__sons = sons;
    class FauxAudioContext {
      state = "running";
      currentTime = 0;
      destination = {};
      resume() {
        return Promise.resolve();
      }
      createGain() {
        const gain = {
          initial: 0,
          setValueAtTime(v: number) {
            gain.initial = v;
          },
          exponentialRampToValueAtTime() {},
        };
        return { gain, connect() {} };
      }
      createOscillator() {
        const osc = {
          frequency: { value: 0 },
          amp: null as null | { gain: { initial: number } },
          connect(node: { gain?: { initial: number } }) {
            if (node.gain) osc.amp = node as { gain: { initial: number } };
          },
          start() {},
          stop(t: number) {
            sons.push({
              freq: osc.frequency.value,
              gain: osc.amp?.gain.initial ?? 0,
              duree: t,
            });
          },
        };
        return osc;
      }
    }
    Object.defineProperty(window, "AudioContext", { value: FauxAudioContext });
  });
  return () => page.evaluate(() => (window as unknown as { __sons: Son[] }).__sons.slice());
}

export interface Son {
  freq: number;
  gain: number;
  duree: number;
}

export const tics = (sons: Son[]) => sons.filter((s) => s.duree < 0.1);
export const dings = (sons: Son[]) => sons.filter((s) => s.duree >= 1);
