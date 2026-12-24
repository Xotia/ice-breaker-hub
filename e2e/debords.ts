import type { Locator } from "@playwright/test";

/**
 * Les textes qui ne tiennent pas dans leur emplacement ; avec `textes`, ceux
 * d'entre eux qui n'y tiendraient pas à la place du texte actuel.
 *
 * En hauteur, 0,15 em de tolérance : avec certaines polices (Segoe UI, environ
 * 1,33 em), les glyphes dépassent une ligne de 1,2 sans que rien ne soit coupé,
 * et `scrollHeight` le compte. Une ligne de trop dépasse bien davantage.
 */
export function debords(emplacements: Locator, textes?: readonly string[]): Promise<string[]> {
  return emplacements.evaluateAll(
    (elements, liste) =>
      elements.flatMap((el) => {
        const origine = el.textContent ?? "";
        const marge = 0.15 * parseFloat(getComputedStyle(el).fontSize);
        const trop = (liste ?? [origine]).filter((texte) => {
          if (liste) el.textContent = texte;
          return el.scrollHeight > el.clientHeight + marge || el.scrollWidth > el.clientWidth + 1;
        });
        if (liste) el.textContent = origine;
        return trop;
      }),
    textes ?? null,
  );
}
