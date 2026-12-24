// Téléphone à l'heure décalée : seule l'horloge murale du navigateur ment
// (Date), comme sur un téléphone mal réglé.
import type { Page } from "@playwright/test";

/** Décale `Date` de `ms` dans cette page, puis la recharge. */
export async function decalerHorloge(page: Page, ms: number): Promise<void> {
  await page.addInitScript((decalage) => {
    const w = window as unknown as { __decalage: number };
    w.__decalage = decalage;
    const Vraie = Date;
    class Decalee extends Vraie {
      constructor(...args: unknown[]) {
        if (args.length) super(...(args as [number]));
        else super(Vraie.now() + w.__decalage);
      }
      static now() {
        return Vraie.now() + w.__decalage;
      }
    }
    (window as unknown as { Date: unknown }).Date = Decalee;
  }, ms);
  await page.reload();
}

/**
 * Écran verrouillé puis rallumé : pendant le sommeil, seule l'horloge murale
 * avance à coup sûr (certains téléphones figent l'horloge monotone).
 */
export async function dormir(page: Page, ms: number): Promise<void> {
  await page.evaluate((duree) => {
    (window as unknown as { __decalage: number }).__decalage += duree;
  }, ms);
}

/** Secondes affichées par un chrono, au format « 7 s » ou « 0:07 ». */
export function secondes(texte: string): number {
  const [a, b] = texte.trim().replace(/\s*s\)?$/, "").split(":");
  return b === undefined ? Number.parseInt(a, 10) : Number(a) * 60 + Number(b);
}
