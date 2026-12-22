/**
 * Rang d'un joueur dans un classement trié par points décroissants : à égalité,
 * même rang, et le suivant saute les places prises (1, 1, 3), comme au Blind Test.
 */
export function rang(classement: readonly { points: number }[], points: number): number {
  return classement.findIndex((ligne) => ligne.points === points) + 1;
}
