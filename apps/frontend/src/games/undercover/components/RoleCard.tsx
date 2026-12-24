// Carte de rôle privée d'un joueur pour la manche en cours.
//
// Les trois rôles ont exactement la même carte (mise en page, couleurs, hauteur),
// pour qu'on ne devine pas le rôle de loin : seuls les textes changent, dans des
// emplacements de hauteur fixe (classes `sf-*`, partagées avec Spyfall).
//
// Deux variantes : complète (ROLE_REVEAL, avec une consigne) et `compact`
// (DESCRIPTION / VOTE / MRWHITE_GUESS), sans consigne et épinglée en haut de
// l'écran pour garder le mot visible pendant tout le tour.

import type { IUndercoverRole } from '@undercover/shared';

interface Props {
  role: IUndercoverRole;
  compact?: boolean;
}

const ROLE_LABELS: Record<IUndercoverRole['role'], string> = {
  CIVILIAN: 'Civil',
  UNDERCOVER: 'Undercover',
  MRWHITE: 'Mr. White',
};

const HINTS: Record<IUndercoverRole['role'], string> = {
  CIVILIAN: 'Décrivez votre mot sans le révéler, et démasquez les infiltrés.',
  UNDERCOVER:
    'Vous avez un mot proche mais différent des civils. Fondez-vous dans la masse.',
  MRWHITE: 'Écoutez les descriptions pour deviner le mot des civils.',
};

export default function RoleCard({ role, compact = false }: Props) {
  return (
    <section
      className={`card role-card sf-role uc-role${compact ? ' uc-role-compact' : ''}`}
    >
      <p className="uc-role-name">{ROLE_LABELS[role.role]}</p>
      <p className="sf-slot sf-main">
        {role.role === 'MRWHITE' ? 'Aucun mot' : role.word}
      </p>
      {!compact && <p className="sf-slot uc-role-hint">{HINTS[role.role]}</p>}
    </section>
  );
}
