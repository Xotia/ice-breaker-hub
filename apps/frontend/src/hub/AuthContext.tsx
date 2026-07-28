import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";

const DEFAULT_AVATAR = "🎬";

interface AuthContextValue {
  playerId: string | null;
  sessionId: string | null;
  pseudo: string;
  avatar: string;
  isHost: boolean;
  setIdentity: (
    playerId: string,
    sessionId: string,
    pseudo: string,
    avatar: string,
  ) => void;
  setIsHost: (isHost: boolean) => void;
  clearIdentity: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [playerId, setPlayerId] = useState<string | null>(() =>
    localStorage.getItem("playerId"),
  );
  const [sessionId, setSessionId] = useState<string | null>(() =>
    localStorage.getItem("sessionId"),
  );
  const [pseudo, setPseudo] = useState<string>(
    () => localStorage.getItem("pseudo") ?? "",
  );
  const [avatar, setAvatar] = useState<string>(
    () => localStorage.getItem("avatar") ?? DEFAULT_AVATAR,
  );
  const [isHost, setIsHost] = useState(false);

  const setIdentity = useCallback(
    (
      nextPlayerId: string,
      nextSessionId: string,
      nextPseudo: string,
      nextAvatar: string,
    ) => {
      localStorage.setItem("playerId", nextPlayerId);
      localStorage.setItem("sessionId", nextSessionId);
      localStorage.setItem("pseudo", nextPseudo);
      localStorage.setItem("avatar", nextAvatar);
      setPlayerId(nextPlayerId);
      setSessionId(nextSessionId);
      setPseudo(nextPseudo);
      setAvatar(nextAvatar);
    },
    [],
  );

  const clearIdentity = useCallback(() => {
    localStorage.removeItem("playerId");
    localStorage.removeItem("sessionId");
    localStorage.removeItem("pseudo");
    localStorage.removeItem("avatar");
    setPlayerId(null);
    setSessionId(null);
    setPseudo("");
    setAvatar(DEFAULT_AVATAR);
    setIsHost(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        playerId,
        sessionId,
        pseudo,
        avatar,
        isHost,
        setIdentity,
        setIsHost,
        clearIdentity,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
