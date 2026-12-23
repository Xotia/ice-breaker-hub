# 0004 — Accès à distance : Funnel et portail à lien secret

Date : 2026-12-23. Statut : acceptée, publication après la revue de sécurité.

- **Tailscale Funnel**, port 10000 : un simple lien, rien à installer. Écarté :
  un accès sans barrière, l'adresse étant publique et facile à trouver.
- **Second port dans le même processus** (3001, publié sur `127.0.0.1:3081`) :
  un seul point vérifie la session, puis confie la requête ou l'upgrade au
  serveur principal. Pas de liste de routes à tenir. Public ou local, c'est le
  port qui le dit, jamais un en-tête.
- **Lien avec la clé après `#`**, échangée contre un cookie signé de 30 jours
  (HMAC de la clé) : ni mot de passe à taper, ni session côté serveur. Changer
  la clé invalide tout.
- **L'invitation porte la clé** (2026-12-23, demande de Kévin après essai) :
  sur le port public, `GET /portail/cle` la rend à une session ouverte, et le
  QR code comme les liens d'invitation l'ajoutent après `#`. Un seul geste pour
  entrer et rejoindre. Contrepartie : toute personne admise, ou détenant un
  cookie valide, peut lire la clé et la transmettre.
- **Limites** : une clé commune, donc pas de retrait d'un seul invité ; les
  cookies sont communs aux ports du même nom d'hôte (Aimant, Jellyfin).
