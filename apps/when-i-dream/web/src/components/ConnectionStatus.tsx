import { useSocketConnection } from "../hooks/useSocketConnection";

export function ConnectionStatus() {
  const isConnected = useSocketConnection();

  return (
    <div
      className={`connection-status${isConnected ? " connection-status--connected" : ""}`}
      role="status"
    >
      <span className="connection-status__dot" aria-hidden="true" />
      <span>{isConnected ? "Connecté au serveur" : "Déconnecté"}</span>
    </div>
  );
}
