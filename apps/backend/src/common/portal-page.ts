/**
 * Page du portail, sans aucune ressource externe (tout le reste est refusé sans
 * session). Elle échange la clé du `#cle=` contre le cookie de session, retire
 * la clé de la barre d'adresse et recharge la page demandée.
 */
export const PORTAL_PAGE = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<link rel="icon" href="data:,">
<title>Ice-Breaker : accès</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
    background: #14121f; color: #f4f2ff; font: 1.15rem/1.5 system-ui, sans-serif; }
  main { max-width: 22rem; padding: 1.5rem; text-align: center; }
</style>
</head>
<body>
<main>
  <h1>Ice-Breaker</h1>
  <p id="message" role="status">Ouvrez le lien d'accès que vous avez reçu, en entier, ou scannez le QR code d'un joueur.</p>
</main>
<noscript>Activez JavaScript pour entrer.</noscript>
<script>
  const message = document.getElementById("message");
  let key = location.hash.startsWith("#cle=") ? location.hash.slice(5) : "";
  try { key = decodeURIComponent(key); } catch {}
  addEventListener("hashchange", () => location.reload());
  async function enter() {
    message.textContent = "Ouverture en cours…";
    let status = 0;
    try {
      status = (await fetch("/portail/cle", { method: "POST", body: key })).status;
    } catch {}
    if (status === 204) {
      history.replaceState(null, "", location.origin + location.pathname + location.search);
      // Une seule fois : si le navigateur refuse le cookie, pas de boucle.
      location.reload();
    } else if (status === 401) {
      message.textContent = "Ce lien n'est plus valable. Demandez le nouveau lien.";
    } else if (status === 429) {
      message.textContent = "Trop d'essais. Patientez dix minutes, puis rouvrez le lien.";
    } else {
      message.textContent = "Connexion impossible. Vérifiez le réseau, puis rechargez la page.";
    }
  }
  if (key) enter();
</script>
</body>
</html>
`;
