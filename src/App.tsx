import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Index from "./pages/Index";
import PlayMode from "./pages/PlayMode";
import DailyChallenge from "./pages/DailyChallenge";
import SolverLab from "./pages/SolverLab";
import TileEditor from "./pages/TileEditor";
import TileLibrary from "./pages/TileLibrary";
import BoardBuilder from "./pages/BoardBuilder";
import SettingsPage from "./pages/SettingsPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/play" element={<PlayMode />} />
          <Route path="/daily" element={<DailyChallenge />} />
          <Route path="/solver" element={<SolverLab />} />
          <Route path="/tile-editor" element={<TileEditor />} />
          <Route path="/library" element={<TileLibrary />} />
          <Route path="/board-builder" element={<BoardBuilder />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
