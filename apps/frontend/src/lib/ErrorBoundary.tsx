// Une erreur de rendu démonte toute l'application : à la place d'une page
// blanche, un écran avec « Recharger ». Partagé avec When I Dream, d'où les
// styles sur place.

import { Component, type CSSProperties, type ReactNode } from "react";
import { reportError } from "./report";

const SCREEN: CSSProperties = {
  minHeight: "100dvh",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 16,
  padding: 24,
  boxSizing: "border-box",
  textAlign: "center",
};

const BUTTON: CSSProperties = {
  font: "inherit",
  fontWeight: 700,
  minHeight: 48,
  minWidth: 200,
  borderRadius: 12,
  border: "2px solid currentColor",
  background: "transparent",
  color: "inherit",
  cursor: "pointer",
};

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    reportError("rendu", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" style={SCREEN} data-testid="error-screen">
        <h1>Oups, l'écran a planté</h1>
        <p>Recharge la page pour reprendre.</p>
        <button type="button" style={BUTTON} onClick={() => location.reload()}>
          Recharger
        </button>
      </div>
    );
  }
}
