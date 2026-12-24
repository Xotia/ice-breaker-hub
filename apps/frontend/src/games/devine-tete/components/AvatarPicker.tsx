// Sélecteur d'avatar (emoji) réutilisable — dupliqué depuis Blind Test (convention
// plateforme : chaque jeu duplique ses petits composants d'écran d'accueil).

import { AVATARS } from '../lib/avatars';

interface Props {
  value: string;
  onChange: (avatar: string) => void;
}

export default function AvatarPicker({ value, onChange }: Props) {
  return (
    <div className="avatar-picker" role="radiogroup" aria-label="Choix de l'avatar">
      {AVATARS.map((avatar) => (
        <button
          type="button"
          key={avatar}
          className={`avatar-option ${value === avatar ? 'selected' : ''}`}
          role="radio"
          aria-checked={value === avatar}
          aria-label={`Avatar ${avatar}`}
          onClick={() => onChange(avatar)}
        >
          {avatar}
        </button>
      ))}
    </div>
  );
}
