// Carte de rôle privée d'un joueur pour la manche en cours.
//
// Innocent : lieu mystère et activité. Imposteur : son statut et son objectif,
// jamais le lieu ni d'activité (le serveur filtre déjà ces champs).
//
// Les deux rôles ont exactement la même carte (mise en page, couleurs, hauteur),
// pour qu'on ne repère pas l'imposteur d'un coup d'œil : seuls les textes
// changent, dans des emplacements de hauteur fixe (voir `.sf-role` dans le CSS).

import type { ISpyfallRole } from '@spyfall/shared';

interface Props {
  role: ISpyfallRole;
  /** Contenu caché ; la carte garde sa taille. */
  hidden: boolean;
  onToggleHidden: () => void;
}

const IMPOSTER_TIPS = [
  'Chaque réponse entendue est un indice.',
  'Démasqué, vous pourrez encore deviner le lieu.',
  'Restez vague, mais sans hésiter.',
];
const INNOCENT_TIPS = [
  'Parlez de votre activité à demi-mot.',
  'Ne nommez jamais le lieu.',
  'Repérez qui répond à côté.',
];

export default function RoleCard({ role, hidden, onToggleHidden }: Props) {
  const content = role.isImposter
    ? {
        label: 'Votre rôle',
        main: "Vous êtes l'imposteur",
        secondLabel: 'Votre objectif',
        second: 'Trouvez le lieu sans vous trahir.',
        tips: IMPOSTER_TIPS,
      }
    : {
        label: 'Lieu mystère',
        main: role.location,
        secondLabel: 'Votre activité',
        second: role.activity,
        tips: INNOCENT_TIPS,
      };

  return (
    <section className="card role-card sf-role">
      <div className="sf-role-face">
        <div className={hidden ? 'sf-role-body sf-role-body-hidden' : 'sf-role-body'}>
          <p className="sf-label">{content.label}</p>
          <p className="sf-slot sf-main">{content.main}</p>
          <p className="sf-label">{content.secondLabel}</p>
          <p className="sf-slot sf-second">{content.second}</p>
          <ul className="sf-tips">
            {content.tips.map((tip) => (
              <li key={tip} className="sf-slot">
                {tip}
              </li>
            ))}
          </ul>
        </div>
        {hidden && <p className="sf-role-cover">Rôle masqué</p>}
      </div>
      <button type="button" className="btn" onClick={onToggleHidden}>
        {hidden ? 'Afficher mon rôle' : 'Masquer mon rôle'}
      </button>
    </section>
  );
}
