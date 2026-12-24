// Envoi des erreurs du navigateur au journal du serveur. Partagé avec When I
// Dream. Jamais de pseudo, de mot ni de clé : le chemin part sans query ni
// fragment, et une valeur levée qui n'est pas une `Error` n'est pas recopiée.
// Le serveur nettoie et borne à son tour.

const MAX_PER_PAGE = 5;
const sent = new Set<string>();

export type ReportType = "error" | "rejet" | "rendu";

/** N'échoue jamais, et n'attend rien : un envoi raté est abandonné. */
export function reportError(type: ReportType, error: unknown): void {
  try {
    const known = error instanceof Error;
    const message = known ? `${error.name}: ${error.message}` : `valeur levée (${typeof error})`;
    const stack = (known && error.stack) || "";
    const key = `${message}\n${stack}`;
    if (sent.size >= MAX_PER_PAGE || sent.has(key)) return;
    sent.add(key);
    void fetch("/journal/navigateur", {
      method: "POST",
      // `text/plain` : le serveur lit et borne lui-même le corps.
      headers: { "Content-Type": "text/plain" },
      keepalive: true,
      body: JSON.stringify({
        type,
        jeu: location.pathname.split("/")[1] || "hub",
        chemin: location.pathname.slice(0, 100),
        message: message.slice(0, 300),
        // Sans le message, qui ouvre la pile.
        pile: stack.replace(known ? error.message : "", "").slice(0, 1500),
        navigateur: navigator.userAgent.slice(0, 200),
      }),
    }).catch(() => undefined);
  } catch {
    /* le journal ne doit rien casser */
  }
}

/** Erreurs hors rendu React : gestionnaires d'événements, minuteurs, promesses. */
export function watchErrors(): void {
  addEventListener("error", (event) => reportError("error", event.error));
  addEventListener("unhandledrejection", (event) => reportError("rejet", event.reason));
}
