interface GameCardProps {
  emoji: string;
  title: string;
  description: string;
  /** Si false, la carte est grisée, non cliquable et affiche un badge. */
  available: boolean;
  /** Texte du badge d'une carte indisponible. */
  badge?: string;
  onClick?: () => void;
}

/**
 * Carte d'un jeu sur la HubPage. Composant partagé : chaque nouveau jeu
 * s'affiche en réutilisant cette carte.
 */
export default function GameCard({
  emoji,
  title,
  description,
  available,
  badge = "Bientôt",
  onClick,
}: GameCardProps) {
  return (
    <button
      className={`game-card ${available ? "" : "disabled"}`}
      disabled={!available}
      onClick={() => available && onClick?.()}
    >
      <span className="game-card-emoji">{emoji}</span>
      <span className="game-card-title">{title}</span>
      <span className="game-card-desc">{description}</span>
      {!available && <span className="game-card-badge">{badge}</span>}
    </button>
  );
}
