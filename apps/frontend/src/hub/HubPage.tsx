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
}

const GAMES: GameEntry[] = [
  {
    id: "fauxculte",
    title: "Faux-Culte",
    description: "Le quiz buzz des critiques de films cultes",
    emoji: "🎬",
    path: "/fauxculte",
    available: true,
  },
  {
    id: "spyfall",
    title: "Spyfall",
    description: "Trouvez l'espion avant qu'il ne découvre le lieu secret",
    emoji: "🕵️",
    path: "/spyfall",
    available: true,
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
            onClick={() => navigate(game.path)}
          />
        ))}
      </div>
    </div>
  );
}
