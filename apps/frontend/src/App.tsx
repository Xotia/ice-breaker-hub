import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import HubPage from "./hub/HubPage";
import HomePage from "./games/fauxculte/pages/HomePage";
import LobbyPage from "./games/fauxculte/pages/LobbyPage";
import GamePage from "./games/fauxculte/pages/GamePage";
import ResultsPage from "./games/fauxculte/pages/ResultsPage";
import HistoryPage from "./games/fauxculte/pages/HistoryPage";
import SpyfallHomePage from "./games/spyfall/pages/HomePage";
import SpyfallLobbyPage from "./games/spyfall/pages/LobbyPage";
import SpyfallGamePage from "./games/spyfall/pages/GamePage";
import SpyfallResultsPage from "./games/spyfall/pages/ResultsPage";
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
        <Route path="/spyfall" element={<SpyfallHomePage />} />
        <Route
          path="/spyfall/session/:id/lobby"
          element={<SpyfallLobbyPage />}
        />
        <Route path="/spyfall/session/:id/game" element={<SpyfallGamePage />} />
        <Route
          path="/spyfall/session/:id/results"
          element={<SpyfallResultsPage />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
