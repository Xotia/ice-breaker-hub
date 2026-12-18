// Bip et vibration de fin de temps. Optionnels : toute erreur (navigateur sans
// WebAudio, lecture automatique refusée, pas de vibreur) est ignorée.

export function signalTimeUp(): void {
  try {
    navigator.vibrate?.([300, 100, 300]);
  } catch {
    /* sans vibreur */
  }
  try {
    const Ctx = window.AudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    osc.frequency.value = 880;
    osc.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
    osc.onended = () => void ctx.close();
  } catch {
    /* sans son */
  }
}
