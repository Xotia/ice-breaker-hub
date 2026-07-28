import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import HubPage from "./hub/HubPage";
import HomePage from "./games/fauxculte/pages/HomePage";
import LobbyPage from "./games/fauxculte/pages/LobbyPage";
import GamePage from "./games/fauxculte/pages/GamePage";
import ResultsPage from "./games/fauxculte/pages/ResultsPage";
import HistoryPage from "./games/fauxculte/pages/HistoryPage";
import "./index.css";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HubPage />} />
        <Route path="/fauxculte" element={<HomePage />} />
        <Route path="/fauxculte/session/:id/lobby" element={<LobbyPage />} />
        <Route path="/fauxculte/session/:id/game" element={<GamePage />} />
        <Route
          path="/fauxculte/session/:id/game/:gameId/results"
          element={<ResultsPage />}
        />
        <Route
          path="/fauxculte/session/:id/history"
          element={<HistoryPage />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
