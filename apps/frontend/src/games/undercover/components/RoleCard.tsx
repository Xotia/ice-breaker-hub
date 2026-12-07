// Carte de rôle privée d'un joueur pour la manche en cours.
//
// Deux variantes :
// - complète (par défaut, phase ROLE_REVEAL) : badge + mot + indice ;
// - `compact` (DESCRIPTION / VOTE / MRWHITE_GUESS) : bandeau réduit épinglé
//   en haut de l'écran, sans le paragraphe d'indice, pour garder le mot du
//   joueur visible pendant tout le tour sans dominer visuellement le reste
//   de l'UI (voir la note de livraison sur le bug « mot invisible après le
//   flash de ROLE_REVEAL »).

import type { IUndercoverRole } from '@undercover/shared';

interface Props {
  role: IUndercoverRole;
  compact?: boolean;
}

const ROLE_LABELS: Record<IUndercoverRole['role'], string> = {
  CIVILIAN: '🟢 Civil',
  UNDERCOVER: '🕵️ Undercover',
  MRWHITE: '❓ Mr. White',
};

export default function RoleCard({ role, compact = false }: Props) {
  if (compact) {
    return (
      <section
        className={`card role-card-compact role-card-${role.role.toLowerCase()}`}
      >
        <span className="role-badge">{ROLE_LABELS[role.role]}</span>
        {role.role === 'MRWHITE' ? (
          <span className="hint">Pas de mot — improvise !</span>
        ) : (
          <span className="role-location">{role.word}</span>
        )}
      </section>
    );
  }

  return (
    <section className={`card role-card role-card-${role.role.toLowerCase()}`}>
      <span className="role-badge">{ROLE_LABELS[role.role]}</span>

      {role.role === 'MRWHITE' ? (
        <p className="role-headline">Tu n'as pas de mot — improvise !</p>
      ) : (
        <div className="role-field">
          <span className="field-label">Votre mot</span>
          <p className="role-location">{role.word}</p>
        </div>
      )}

      <p className="hint">
        {role.role === 'CIVILIAN' &&
          "Décrivez votre mot sans le révéler, et démasquez les infiltrés."}
        {role.role === 'UNDERCOVER' &&
          'Vous avez un mot proche mais différent des civils. Fondez-vous dans la masse.'}
        {role.role === 'MRWHITE' &&
          "Écoutez les descriptions pour deviner le mot des civils. Vous n'aurez pas d'autre indice."}
      </p>
    </section>
  );
}
