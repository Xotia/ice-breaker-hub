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
import UndercoverHomePage from "./games/undercover/pages/HomePage";
import UndercoverLobbyPage from "./games/undercover/pages/LobbyPage";
import UndercoverGamePage from "./games/undercover/pages/GamePage";
import UndercoverResultsPage from "./games/undercover/pages/ResultsPage";
import RankKingHomePage from "./games/rank-king/pages/HomePage";
import RankKingLobbyPage from "./games/rank-king/pages/LobbyPage";
import RankKingGamePage from "./games/rank-king/pages/GamePage";
import BlindTestHomePage from "./games/blind-test/pages/HomePage";
import BlindTestLobbyPage from "./games/blind-test/pages/LobbyPage";
import BlindTestGamePage from "./games/blind-test/pages/GamePage";
import ToutPileHomePage from "./games/tout-pile/pages/HomePage";
import ToutPileGamePage from "./games/tout-pile/pages/GamePage";
import ToutPileResultsPage from "./games/tout-pile/pages/ResultsPage";
import ToutPileFlagsPage from "./games/tout-pile/pages/FlagsPage";
import TimesUpHomePage from "./games/times-up/pages/HomePage";
import TimesUpGamePage from "./games/times-up/pages/GamePage";
import TimesUpResultsPage from "./games/times-up/pages/ResultsPage";
import QuiSuisJeHomePage from "./games/qui-suis-je/pages/HomePage";
import QuiSuisJeGamePage from "./games/qui-suis-je/pages/GamePage";
import QuiSuisJeResultsPage from "./games/qui-suis-je/pages/ResultsPage";
import FamilleEnOrHomePage from "./games/famille-en-or/pages/HomePage";
import FamilleEnOrGamePage from "./games/famille-en-or/pages/GamePage";
import FamilleEnOrResultsPage from "./games/famille-en-or/pages/ResultsPage";
import DevineTeteHomePage from "./games/devine-tete/pages/HomePage";
import DevineTeteLobbyPage from "./games/devine-tete/pages/LobbyPage";
import DevineTeteGamePage from "./games/devine-tete/pages/GamePage";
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
        <Route path="/undercover" element={<UndercoverHomePage />} />
        <Route
          path="/undercover/session/:id/lobby"
          element={<UndercoverLobbyPage />}
        />
        <Route
          path="/undercover/session/:id/game"
          element={<UndercoverGamePage />}
        />
        <Route
          path="/undercover/session/:id/results"
          element={<UndercoverResultsPage />}
        />
        <Route path="/rank-king" element={<RankKingHomePage />} />
        <Route
          path="/rank-king/session/:id/lobby"
          element={<RankKingLobbyPage />}
        />
        <Route
          path="/rank-king/session/:id/game"
          element={<RankKingGamePage />}
        />
        <Route path="/blind-test" element={<BlindTestHomePage />} />
        <Route
          path="/blind-test/session/:id/lobby"
          element={<BlindTestLobbyPage />}
        />
        <Route
          path="/blind-test/session/:id/game"
          element={<BlindTestGamePage />}
        />
        <Route path="/tout-pile" element={<ToutPileHomePage />} />
        <Route path="/tout-pile/game" element={<ToutPileGamePage />} />
        <Route path="/tout-pile/results" element={<ToutPileResultsPage />} />
        <Route path="/tout-pile/flags" element={<ToutPileFlagsPage />} />
        <Route path="/times-up" element={<TimesUpHomePage />} />
        <Route path="/times-up/game" element={<TimesUpGamePage />} />
        <Route path="/times-up/results" element={<TimesUpResultsPage />} />
        <Route path="/qui-suis-je" element={<QuiSuisJeHomePage />} />
        <Route path="/qui-suis-je/game" element={<QuiSuisJeGamePage />} />
        <Route path="/qui-suis-je/results" element={<QuiSuisJeResultsPage />} />
        <Route path="/famille-en-or" element={<FamilleEnOrHomePage />} />
        <Route path="/famille-en-or/game" element={<FamilleEnOrGamePage />} />
        <Route
          path="/famille-en-or/results"
          element={<FamilleEnOrResultsPage />}
        />
        <Route path="/devine-tete" element={<DevineTeteHomePage />} />
        <Route
          path="/devine-tete/session/:id/lobby"
          element={<DevineTeteLobbyPage />}
        />
        <Route
          path="/devine-tete/session/:id/game"
          element={<DevineTeteGamePage />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
