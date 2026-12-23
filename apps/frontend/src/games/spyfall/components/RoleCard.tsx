// Carte de rôle privée d'un joueur pour la manche en cours.
//
// - Innocent : affiche le lieu mystère et son activité.
// - Imposteur : affiche son statut + l'objectif, JAMAIS le lieu ni d'activité
//   (le serveur filtre déjà ces champs, voir SpyfallGameService.getRoleForPlayer).

import type { ISpyfallRole } from '@spyfall/shared';

interface Props {
  role: ISpyfallRole;
}

export default function RoleCard({ role }: Props) {
  if (role.isImposter) {
    return (
      <section className="card role-card role-card-imposter">
        <span className="role-badge role-badge-imposter">🕵️ Imposteur</span>
        <p className="role-headline">Vous êtes l'IMPOSTEUR !</p>
        <p className="role-objective">
          Objectif : ne pas vous faire démasquer pendant la discussion.
        </p>
        <ul className="role-tips">
          <li>Écoutez pour deviner le lieu mystère.</li>
          <li>Posez des questions ouvertes, restez vague dans vos réponses.</li>
          <li>Démasqué par le vote, vous pourrez encore deviner le lieu pour un point.</li>
        </ul>
      </section>
    );
  }

  return (
    <section className="card role-card role-card-innocent">
      <span className="role-badge role-badge-innocent">🟢 Innocent</span>
      <div className="role-field">
        <span className="field-label">Lieu mystère</span>
        <p className="role-location">{role.location}</p>
      </div>
      <div className="role-field">
        <span className="field-label">Votre activité</span>
        <p className="role-activity">{role.activity}</p>
      </div>
      <p className="hint">
        Discutez subtilement de votre activité sans révéler le lieu, et démasquez
        l'imposteur.
      </p>
    </section>
  );
}
