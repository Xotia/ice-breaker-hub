import { formatNightSeconds, NIGHT_SECONDS_CHOICES } from "@when-i-dream/shared";

/** Night length in the lobby: the host chooses, the others read it. The server checks it. */
export function NightSetting({
  seconds,
  isHost,
  onChange,
}: {
  seconds: number;
  isHost: boolean;
  onChange: (seconds: number) => void;
}) {
  if (!isHost) {
    return (
      <p className="lobby__notice" data-testid="lobby-night-duration">
        Durée de la nuit : {formatNightSeconds(seconds)}
      </p>
    );
  }
  return (
    <fieldset className="night-setting" data-testid="lobby-night-duration">
      <legend>Durée de la nuit</legend>
      {NIGHT_SECONDS_CHOICES.map((choice) => (
        <label key={choice} className="night-setting__choice">
          <input
            type="radio"
            name="night-seconds"
            checked={seconds === choice}
            onChange={() => onChange(choice)}
          />
          <span>{formatNightSeconds(choice)}</span>
        </label>
      ))}
    </fieldset>
  );
}
