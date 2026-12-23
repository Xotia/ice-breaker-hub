import { useEffect, useState } from "react";

/**
 * Adresse d'invitation. Sur l'accès à distance, le portail rend la clé à une
 * session ouverte : elle est ajoutée après `#`, et l'invitation suffit pour
 * entrer. Ailleurs (Wi-Fi, développement), la réponse n'est pas ce JSON et
 * l'adresse reste inchangée. `url` vaut `null` tant qu'on ne sait pas, pour ne
 * jamais montrer un lien qui n'ouvrirait rien.
 */
export function useInviteUrl(baseUrl: string): { url: string | null; isPublic: boolean } {
  // La clé reste en mémoire : ni stockage, ni journal.
  const [key, setKey] = useState<string | null>();

  useEffect(() => {
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 5000);
    let active = true;
    fetch("/portail/cle", { cache: "no-store", signal: abort.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: unknown) => (body as { cle?: unknown } | null)?.cle)
      .catch(() => null)
      .then((cle) => {
        if (active) setKey(typeof cle === "string" && cle ? cle : null);
      });
    return () => {
      active = false;
      clearTimeout(timeout);
      abort.abort();
    };
  }, []);

  if (key === undefined) return { url: null, isPublic: false };
  if (key === null) return { url: baseUrl, isPublic: false };
  return { url: `${baseUrl}#cle=${encodeURIComponent(key)}`, isPublic: true };
}
