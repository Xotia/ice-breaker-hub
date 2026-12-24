import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { AuthProvider } from "./hub/AuthContext.tsx";
import { ErrorBoundary } from "./lib/ErrorBoundary.tsx";
import { watchErrors } from "./lib/report.ts";

watchErrors();

// La clé d'accès (`#cle=…`) ne reste pas dans la barre d'adresse d'un appareil
// déjà entré, où le portail n'a pas eu à la retirer.
function retirerCle() {
  if (!location.hash.startsWith("#cle=")) return;
  history.replaceState(history.state, "", location.origin + location.pathname + location.search);
}
retirerCle();
addEventListener("hashchange", retirerCle);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);
