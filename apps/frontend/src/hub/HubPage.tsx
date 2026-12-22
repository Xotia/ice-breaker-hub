import { useNavigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import GameCard from "../components/shared/GameCard";
import PlayerAvatar from "../components/shared/PlayerAvatar";

interface GameEntry {
  id: string;
  title: string;
  description: string;
  emoji: string;
  path: string;
  available: boolean;
  badge?: string;
  /** Appli servie à part par le backend : chargement de page complet, pas de routeur. */
  external?: boolean;
}

const GAMES: GameEntry[] = [
  {
    id: "spyfall",
    title: "Spyfall",
    description: "Trouvez l'espion avant qu'il ne découvre le lieu secret",
    emoji: "🕵️",
    path: "/spyfall",
    available: true,
  },
  {
    id: "undercover",
    title: "Undercover",
    description:
      "Qui est l'infiltré ? Démasque les Undercover et Mr. White avant qu'ils ne devinent le mot des civils.",
    emoji: "🎭",
    path: "/undercover",
    available: true,
  },
  {
    id: "rank-king",
    title: "Rank King",
    description:
      "Le Roi classe les joueurs selon un thème secret : devine ce thème parmi quatre propositions.",
    emoji: "👑",
    path: "/rank-king",
    available: true,
  },
  {
    id: "blind-test",
    title: "Blind Test",
    description:
      "Un animateur lance les extraits depuis son lecteur de musique : le premier à buzzer répond.",
    emoji: "🎧",
    path: "/blind-test",
    available: true,
  },
  {
    id: "tout-pile",
    title: "Tout Pile",
    description:
      "Devine si la vraie réponse est plus, moins, ou pile — en équipe, sur un seul écran.",
    emoji: "🎯",
    path: "/tout-pile",
    available: true,
  },
  {
    id: "times-up",
    title: "Time's Up",
    description:
      "Trois manches avec les mêmes cartes : décris, un seul mot, puis mime — en équipe, sur un seul téléphone.",
    emoji: "⏱️",
    path: "/times-up",
    available: true,
  },
  {
    id: "qui-suis-je",
    title: "Qui suis-je ?",
    description:
      "Le téléphone sur le front, les autres te font deviner le personnage avant la fin du temps.",
    emoji: "🤔",
    path: "/qui-suis-je",
    available: true,
  },
  {
    id: "famille-en-or",
    title: "Une famille en or",
    description:
      "Deux équipes cherchent les réponses du tableau ; trois fautes, et l'autre équipe peut voler les points.",
    emoji: "👪",
    path: "/famille-en-or",
    available: true,
  },
  {
    id: "when-i-dream",
    title: "When I Dream",
    description:
      "Le rêveur, les yeux fermés, devine les mots que les esprits lui soufflent — en vrai ou en mensonge.",
    emoji: "🌙",
    path: "/when-i-dream/",
    available: true,
    external: true,
  },
  {
    // En pause : les cartes doivent être validées à la main (BESOIN.md, E6).
    id: "fauxculte",
    title: "Faux-Culte",
    description: "Le quiz buzz des critiques de films cultes",
    emoji: "🎬",
    path: "/fauxculte",
    available: false,
    badge: "En pause",
  },
  {
    id: "coming-soon",
    title: "Prochain jeu",
    description: "Un nouveau jeu ice-breaker arrive bientôt…",
    emoji: "🕹️",
    path: "",
    available: false,
  },
];

export default function HubPage() {
  const navigate = useNavigate();
  const { pseudo, avatar } = useAuth();

  return (
    <div className="page hub-page">
      <header className="hub-header">
        <h1>🎲 Ice-Breaker Hub</h1>
        <p className="subtitle">Choisis un jeu pour commencer</p>
      </header>

      {pseudo && (
        <div className="hub-identity">
          <PlayerAvatar avatar={avatar} size={24} className="hub-avatar" />
          <span>
            Connecté en tant que <strong>{pseudo}</strong>
          </span>
        </div>
      )}

      <div className="game-grid">
        {GAMES.map((game) => (
          <GameCard
            key={game.id}
            emoji={game.emoji}
            title={game.title}
            description={game.description}
            available={game.available}
            badge={game.badge}
            onClick={() =>
              game.external
                ? window.location.assign(game.path)
                : navigate(game.path)
            }
          />
        ))}
      </div>
    </div>
  );
}
