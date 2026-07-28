interface BuzzerProps {
  disabled: boolean;
  onBuzz: () => void;
  buzzedBy?: string | null;
  currentPlayerId?: string | null;
}

export default function Buzzer({
  disabled,
  onBuzz,
  buzzedBy,
  currentPlayerId,
}: BuzzerProps) {
  const isBuzzedByMe = buzzedBy === currentPlayerId;
  const isBuzzedByOther = buzzedBy && buzzedBy !== currentPlayerId;

  return (
    <div className="buzzer-wrapper">
      {isBuzzedByOther && <p className="buzz-notice">🔔 Un joueur a buzzé !</p>}
      {isBuzzedByMe && (
        <p className="buzz-notice your-buzz">
          ✅ Tu as buzzé ! Donne ta réponse…
        </p>
      )}
      <button
        className={`buzzer-btn ${disabled ? "disabled" : "active"} ${isBuzzedByMe ? "buzzed" : ""}`}
        onClick={onBuzz}
        disabled={disabled}
      >
        🔔 BUZZER
      </button>
    </div>
  );
}
