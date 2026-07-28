interface PlayerAvatarProps {
  /** Un emoji (ex: "🎬") ou une couleur hex (ex: "#e74c3c"). */
  avatar: string;
  /** Taille en pixels (police pour un emoji, diamètre pour une pastille couleur). */
  size?: number;
  className?: string;
}

/**
 * Affiche l'avatar d'un joueur. Un avatar est soit un emoji, soit une couleur
 * hexadécimale (auquel cas on affiche une pastille ronde de cette couleur).
 * Composant partagé entre tous les jeux de la plateforme.
 */
export default function PlayerAvatar({
  avatar,
  size = 28,
  className,
}: PlayerAvatarProps) {
  if (avatar.startsWith("#")) {
    return (
      <span
        className={className}
        style={{
          background: avatar,
          width: size,
          height: size,
          borderRadius: "50%",
          display: "inline-block",
          verticalAlign: "middle",
          flexShrink: 0,
        }}
      />
    );
  }

  return (
    <span className={className} style={{ fontSize: size, lineHeight: 1 }}>
      {avatar}
    </span>
  );
}
