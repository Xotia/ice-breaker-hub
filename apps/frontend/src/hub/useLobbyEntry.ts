// Entrée dans une salle d'attente, depuis l'accueil d'un jeu : création, ou
// jointure par code. Un code d'un autre jeu mène dans la salle de ce jeu-là.

import { useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { avatarFor, GAMES, type GameId } from './games';
import { createSession, findSession, joinSession } from './sessionApi';

export function useLobbyEntry(currentGame: GameId) {
  const navigate = useNavigate();
  const { setIdentity } = useAuth();

  async function enter(game: GameId, code: string, pseudo: string, avatar: string) {
    const gameAvatar = avatarFor(game, avatar);
    const { playerId } = await joinSession(code, pseudo, gameAvatar);
    GAMES[game].reset();
    setIdentity(playerId, code, pseudo, gameAvatar);
    navigate(`/${game}/session/${code}/lobby`);
  }

  return {
    async createGame(pseudo: string, avatar: string): Promise<void> {
      await enter(currentGame, await createSession(currentGame), pseudo, avatar);
    },
    /** `false` si aucune partie ne porte ce code. */
    async joinByCode(code: string, pseudo: string, avatar: string): Promise<boolean> {
      const session = await findSession(code);
      if (!session) return false;
      await enter(session.game ?? currentGame, code, pseudo, avatar);
      return true;
    },
  };
}
