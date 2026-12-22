// Ce que le buzzer d'un joueur affiche, déduit de l'état envoyé par le serveur.
// Séparé des composants pour Fast Refresh.

import {
  BlindTestPhase,
  ExtractOutcome,
  type IBlindTestExtract,
  type IPlayer,
} from '@blind-test/shared';

/** Les six états du buzzer ; chacun a son texte, la couleur ne porte pas seule le sens. */
export type BuzzerKind =
  | 'closed'
  | 'open'
  | 'mine'
  | 'taken'
  | 'blocked'
  | 'ended';

export interface BuzzerView {
  kind: BuzzerKind;
  label: string;
  hint: string;
}

export function buzzerView(
  extract: IBlindTestExtract,
  playerId: string,
  players: IPlayer[],
): BuzzerView {
  const pseudoOf = (id: string | null) =>
    players.find((p) => p.id === id)?.pseudo ?? 'un joueur';

  if (extract.phase === BlindTestPhase.ENDED) {
    return { kind: 'ended', label: 'Terminé', hint: endedText(extract, pseudoOf) };
  }
  if (extract.phase === BlindTestPhase.BUZZED) {
    if (extract.buzzedBy === playerId) {
      return {
        kind: 'mine',
        label: 'À vous',
        hint: 'Donnez votre réponse à voix haute.',
      };
    }
    return {
      kind: 'taken',
      label: `Pris par ${pseudoOf(extract.buzzedBy)}`,
      hint: 'Les buzzers sont verrouillés pendant sa réponse.',
    };
  }
  if (extract.blocked.includes(playerId)) {
    return {
      kind: 'blocked',
      label: 'Bloqué',
      hint: 'Mauvaise réponse : vous attendez l’extrait suivant.',
    };
  }
  if (extract.phase === BlindTestPhase.OPEN) {
    return {
      kind: 'open',
      label: 'Buzzer',
      hint: 'Appuyez dès que vous avez la réponse.',
    };
  }
  return {
    kind: 'closed',
    label: 'Fermé',
    hint: 'L’animateur n’a pas encore ouvert les buzzers.',
  };
}

/** Résultat d'un extrait terminé, pour tous les écrans. */
export function endedText(
  extract: IBlindTestExtract,
  pseudoOf: (id: string | null) => string,
): string {
  switch (extract.outcome) {
    case ExtractOutcome.CORRECT:
      return `Bonne réponse de ${pseudoOf(extract.winnerId)} : 1 point.`;
    case ExtractOutcome.ALL_BLOCKED:
      return 'Tous les joueurs sont bloqués : aucun point.';
    default:
      return 'Extrait passé : aucun point.';
  }
}
