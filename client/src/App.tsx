import { useEffect } from "react";
import {
  BrowserRouter,
  useLocation,
  useNavigate
} from "./router/Router";
import { SettingsProvider } from "./settings/SettingsContext";
import { HomePage } from "./pages/HomePage";
import { BotConfigPage } from "./pages/BotConfigPage";
import { OnlineConfigPage } from "./pages/OnlineConfigPage";
import { BotGamePage } from "./pages/BotGamePage";
import { OnlineGamePage } from "./pages/OnlineGamePage";

function RedirectHome(): React.JSX.Element {
  const navigate = useNavigate();
  useEffect(() => navigate("/", { replace: true }), [navigate]);
  return <HomePage />;
}

function AppRoutes(): React.JSX.Element {
  const { pathname } = useLocation();
  if (pathname === "/") return <HomePage />;
  if (pathname === "/bot") return <BotConfigPage />;
  if (pathname === "/online") return <OnlineConfigPage />;
  if (pathname === "/game/bot") return <BotGamePage />;
  if (/^\/play\/[^/]+\/?$/.test(pathname)) return <OnlineGamePage />;
  return <RedirectHome />;
}

export function App(): React.JSX.Element {
  return (
    <SettingsProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </SettingsProvider>
  );
}
