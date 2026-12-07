/**
 * Par défaut (sans `CORS_ORIGINS`), autorise localhost et les IP privées du
 * réseau local (10.x, 172.16-31.x, 192.168.x) : le jeu est prévu pour être
 * hébergé sur un PC et rejoint depuis d'autres appareils du même LAN
 * (téléphone, etc.) sans configuration supplémentaire.
 */
const PRIVATE_LAN_ORIGIN =
  /^http:\/\/(localhost|127\.0\.0\.1|10(?:\.\d{1,3}){3}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}|192\.168(?:\.\d{1,3}){2}):\d+$/;

/** Origines CORS autorisées, configurables via `CORS_ORIGINS` (liste séparée par des virgules). */
export function getAllowedOrigins(): string[] | RegExp {
  const raw = process.env.CORS_ORIGINS;
  if (!raw || raw.trim().length === 0) {
    return PRIVATE_LAN_ORIGIN;
  }
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}
