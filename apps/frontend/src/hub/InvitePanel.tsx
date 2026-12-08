import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { copyText } from "./copyText";

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

interface Props {
  /** Accueil du jeu, par exemple `/undercover`. */
  gamePath: string;
  code: string;
}

/** Code de la partie, bouton de copie et QR code qui mène droit à la partie. */
export default function InvitePanel({ gamePath, code }: Props) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const inviteUrl = `${window.location.origin}${gamePath}?code=${code}`;
  const isLocal = LOCAL_HOSTS.includes(window.location.hostname);

  async function handleCopy() {
    setCopyState((await copyText(code)) ? "copied" : "failed");
    setTimeout(() => setCopyState("idle"), 2500);
  }

  return (
    <section className="card invite-panel">
      <span className="field-label">Code de la partie</span>
      <div className="code-row">
        <code className="session-code">{code}</code>
        <button className="btn btn-small" onClick={handleCopy}>
          {copyState === "copied" ? "✓ Copié !" : "Copier"}
        </button>
      </div>
      {copyState === "failed" && (
        <p className="error" role="alert">
          Copie impossible : dictez le code.
        </p>
      )}
      {isLocal ? (
        <p className="hint">
          Pour afficher le QR code, ouvrez l'appli avec l'adresse du réseau
          plutôt que {window.location.hostname}.
        </p>
      ) : (
        <>
          <QRCodeSVG
            className="invite-qr"
            value={inviteUrl}
            size={168}
            marginSize={3}
            title={inviteUrl}
          />
          <p className="hint">
            Scannez avec l'appareil photo, sur le même Wi-Fi, ou saisissez le
            code.
          </p>
        </>
      )}
    </section>
  );
}
