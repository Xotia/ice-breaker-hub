import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { copyText } from "../copyText";
import { useInviteUrl } from "../hooks/useInviteUrl";

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

type CopyState = "idle" | "copied" | "failed";

/** Code de la partie, copie, QR code et partage du lien : comme dans les autres jeux du hub. */
export function InvitePanel({ code }: { code: string }) {
  const [codeState, setCodeState] = useState<CopyState>("idle");
  const [linkState, setLinkState] = useState<CopyState>("idle");
  const baseUrl = `${window.location.origin}${import.meta.env.BASE_URL}?code=${code}`;
  const { url: inviteUrl, isPublic } = useInviteUrl(baseUrl);
  const isLocal = LOCAL_HOSTS.includes(window.location.hostname);
  const shareText = `Rejoins ma partie de When I Dream (code ${code}) : ${inviteUrl}`;
  // Le partage natif n'existe qu'en https : en http sur le Wi-Fi, on passe
  // par des liens vers WhatsApp et les SMS.
  const canShare = typeof navigator.share === "function";

  async function copy(text: string, setState: (state: CopyState) => void): Promise<void> {
    setState((await copyText(text)) ? "copied" : "failed");
    setTimeout(() => setState("idle"), 2500);
  }

  async function handleShare(): Promise<void> {
    try {
      await navigator.share({ title: "When I Dream", text: shareText });
    } catch {
      // Partage annulé par le joueur : rien à faire.
    }
  }

  return (
    <section className="invite">
      <div className="invite__code-row">
        <div className="lobby__code" aria-label="Code de la partie" data-testid="lobby-code">
          {code}
        </div>
        <button
          type="button"
          className="button"
          onClick={() => void copy(code, setCodeState)}
          data-testid="lobby-copy-code-button"
        >
          {codeState === "copied" ? "✓ Copié !" : "Copier"}
        </button>
      </div>
      {codeState === "failed" && (
        <p className="lobby__error" role="alert">
          Copie impossible : dictez le code.
        </p>
      )}

      {isLocal ? (
        <p className="lobby__hint">
          Pour afficher le QR code, ouvrez l'appli avec l'adresse du réseau plutôt que{" "}
          {window.location.hostname}.
        </p>
      ) : !inviteUrl ? (
        <p className="lobby__hint">Préparation du lien…</p>
      ) : (
        <>
          <QRCodeSVG
            className="invite__qr"
            value={inviteUrl}
            size={168}
            marginSize={3}
            title={baseUrl}
          />
          <p className="lobby__hint">
            {isPublic
              ? "Scannez avec l'appareil photo, où que vous soyez. Ce QR code et ce lien donnent accès à l'appli : seulement pour vos invités."
              : "Scannez avec l'appareil photo, sur le même Wi-Fi, ou saisissez le code."}
          </p>
          <div className="invite__share-row">
            <button
              type="button"
              className="button"
              onClick={() => void copy(inviteUrl, setLinkState)}
              data-testid="lobby-copy-link-button"
            >
              {linkState === "copied" ? "✓ Lien copié !" : "Copier le lien"}
            </button>
            {canShare ? (
              <button
                type="button"
                className="button button--primary"
                onClick={() => void handleShare()}
              >
                Partager
              </button>
            ) : (
              <>
                <a
                  className="button invite__whatsapp"
                  href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  WhatsApp
                </a>
                <a className="button invite__sms" href={`sms:?&body=${encodeURIComponent(shareText)}`}>
                  SMS
                </a>
              </>
            )}
          </div>
          {linkState === "failed" && (
            <p className="lobby__error" role="alert">
              Copie du lien impossible : faites scanner le QR code.
            </p>
          )}
        </>
      )}
    </section>
  );
}
