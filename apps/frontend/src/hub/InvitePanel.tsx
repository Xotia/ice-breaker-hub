import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { copyText } from "./copyText";
import { useInviteUrl } from "./useInviteUrl";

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
  const baseUrl = `${window.location.origin}${gamePath}?code=${code}`;
  const { url: inviteUrl, isPublic } = useInviteUrl(baseUrl);
  const isLocal = LOCAL_HOSTS.includes(window.location.hostname);
  const shareText = `Rejoins ma partie (code ${code}) : ${inviteUrl}`;
  // Le partage natif n'existe qu'en https : en http sur le Wi-Fi, on passe
  // par des liens vers WhatsApp et les SMS.
  const canShare = typeof navigator.share === "function";

  async function handleShare() {
    try {
      await navigator.share({ title: "Ice Breaker", text: shareText });
    } catch {
      // Partage annulé par le joueur : rien à faire.
    }
  }

  const [linkState, setLinkState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );

  async function handleCopy() {
    setCopyState((await copyText(code)) ? "copied" : "failed");
    setTimeout(() => setCopyState("idle"), 2500);
  }

  async function handleCopyLink() {
    if (!inviteUrl) return;
    setLinkState((await copyText(inviteUrl)) ? "copied" : "failed");
    setTimeout(() => setLinkState("idle"), 2500);
  }

  return (
    <section className="card invite-panel">
      <span className="field-label">Code de la partie</span>
      <div className="code-row">
        <code className="session-code">{code}</code>
        <button className="btn btn-small btn-ghost" onClick={handleCopy}>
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
      ) : !inviteUrl ? (
        <p className="hint">Préparation du lien…</p>
      ) : (
        <>
          <QRCodeSVG
            className="invite-qr"
            value={inviteUrl}
            size={168}
            marginSize={3}
            title={baseUrl}
          />
          <p className="hint">
            {isPublic
              ? "Scannez avec l'appareil photo, où que vous soyez. Ce QR code et ce lien donnent accès à l'appli : seulement pour vos invités."
              : "Scannez avec l'appareil photo, sur le même Wi-Fi, ou saisissez le code."}
          </p>
          <div className="share-row">
            <button className="btn share-btn share-copy" onClick={handleCopyLink}>
              {linkState === "copied" ? "✓ Lien copié !" : "Copier le lien"}
            </button>
            {canShare ? (
              <button className="btn share-btn btn-primary" onClick={handleShare}>
                Partager
              </button>
            ) : (
              <>
                <a
                  className="btn share-btn share-whatsapp"
                  href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  WhatsApp
                </a>
                <a
                  className="btn share-btn share-sms"
                  href={`sms:?&body=${encodeURIComponent(shareText)}`}
                >
                  SMS
                </a>
              </>
            )}
          </div>
          {linkState === "failed" && (
            <p className="error" role="alert">
              Copie du lien impossible : faites scanner le QR code.
            </p>
          )}
        </>
      )}
    </section>
  );
}
