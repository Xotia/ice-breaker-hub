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
  /** Absent de l'accueil ; la route du jeu reste en place. */
  hidden?: boolean;
}

const GAMES: GameEntry[] = [
  {
    id: "spyfall",
    title: "Spyfall",
    description: "Tous connaissent le lieu secret sauf l'imposteur : démasquez-le sans lui souffler le lieu.",
    emoji: "🕵️",
    path: "/spyfall",
    available: true,
  },
  {
    id: "undercover",
    title: "Undercover",
    description:
      "Chacun donne à voix haute un indice sur son mot secret, puis le vote élimine ceux qui n'ont pas le même mot que les autres.",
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
      "Une équipe donne un nombre, l'autre dit si la vraie réponse est plus, moins ou pile.",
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
      "Le téléphone posé devant toi, écran vers les autres, qui te font deviner le personnage.",
    emoji: "🤔",
    path: "/qui-suis-je",
    available: true,
  },
  {
    id: "devine-tete",
    title: "Devine tête",
    description:
      "Un nom s'affiche sur votre téléphone, tourné vers les autres : devinez-le par des questions à oui ou non.",
    emoji: "🙃",
    path: "/devine-tete",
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
      "Le rêveur, les yeux fermés, devine des mots à partir d'indices dont certains cherchent à le tromper.",
    emoji: "🌙",
    path: "/when-i-dream/",
    available: true,
    external: true,
  },
  {
    // En standby : les cartes doivent être validées à la main (BESOIN.md, E6).
    id: "fauxculte",
    title: "Faux-Culte",
    description: "Le quiz buzz des critiques de films cultes",
    emoji: "🎬",
    path: "/fauxculte",
    available: false,
    hidden: true,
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
        {GAMES.filter((game) => !game.hidden).map((game) => (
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
