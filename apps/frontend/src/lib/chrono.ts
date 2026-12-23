// Sons du chrono de "Qui suis-je ?" et Time's Up, synthétisés avec WebAudio : aucun fichier
// audio. Un seul AudioContext partagé. Tout est optionnel : une erreur (pas de
// WebAudio, lecture refusée) est ignorée et ne bloque jamais le jeu.

let ctx: AudioContext | null = null;

function context(): AudioContext | null {
  try {
    if (!ctx) {
      const Ctx = window.AudioContext;
      if (!Ctx) return null;
      ctx = new Ctx();
    }
    return ctx;
  } catch {
    return null;
  }
}

/** Contexte prêt à jouer ; tente resume() s'il ne tourne pas. */
function running(): AudioContext | null {
  const c = context();
  if (!c) return null;
  try {
    if (c.state !== "running") void Promise.resolve(c.resume()).catch(() => undefined);
  } catch {
    /* ignoré */
  }
  return c;
}

/** À appeler dans un geste de l'utilisateur (iOS l'exige). */
export function unlockAudio(): void {
  running();
}

/** Une note : sinusoïde à `freq` Hz, attaque brève puis décroissance exponentielle. */
function note(c: AudioContext, freq: number, gain: number, duration: number): void {
  const osc = c.createOscillator();
  const amp = c.createGain();
  const t = c.currentTime;
  osc.frequency.value = freq;
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(amp);
  amp.connect(c.destination);
  osc.start(t);
  osc.stop(t + duration);
}

/** Tic bref (environ 50 ms) ; plus aigu et plus fort dans les 10 dernières secondes. */
export function playTick(urgent: boolean): void {
  try {
    const c = running();
    if (c) note(c, urgent ? 1760 : 880, urgent ? 0.5 : 0.25, 0.05);
  } catch {
    /* sans son */
  }
}

/** Cloche de fin : fondamentale et harmoniques, décroissance d'environ 1,2 s, et vibration. */
export function playDing(): void {
  try {
    navigator.vibrate?.([300, 100, 300]);
  } catch {
    /* sans vibreur */
  }
  try {
    const c = running();
    if (!c) return;
    note(c, 880, 0.4, 1.2);
    note(c, 1760, 0.2, 0.8);
    note(c, 2640, 0.1, 0.5);
  } catch {
    /* sans son */
  }
}
