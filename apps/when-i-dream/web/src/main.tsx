import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { ErrorBoundary } from "../../../frontend/src/lib/ErrorBoundary";
import { watchErrors } from "../../../frontend/src/lib/report";
import "./index.css";

// La clé d'accès (`#cle=…`) ne reste pas dans la barre d'adresse d'un appareil
// déjà entré, où le portail n'a pas eu à la retirer.
function retirerCle() {
  if (!location.hash.startsWith("#cle=")) return;
  history.replaceState(history.state, "", location.origin + location.pathname + location.search);
}
retirerCle();
addEventListener("hashchange", retirerCle);

watchErrors();

const container = document.getElementById("root");
if (!container) {
  throw new Error("Root element #root not found");
}

createRoot(container).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
