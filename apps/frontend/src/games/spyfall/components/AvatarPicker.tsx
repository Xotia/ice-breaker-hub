// Sélecteur d'avatar (emoji) réutilisable.
//
// Choix simple pour le MVP : une palette d'emojis. Le composant est contrôlé
// (`value` / `onChange`) afin d'être réutilisable dans d'autres écrans plus tard.

/** Palette d'avatars proposée aux joueurs. */
export const AVATARS = [
  '🕵️', '🦊', '🐼', '🐧', '🦉', '🐸', '🐙', '🦁',
  '🐯', '🐷', '🐵', '🐨', '🦄', '🐳', '🦖', '👽',
];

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
