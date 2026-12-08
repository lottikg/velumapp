import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { HashRouter, Navigate, Route, Routes } from "react-router";
import { ErrorAlert } from "@/components/ErrorAlert";
import { AppLayout } from "@/components/layout/AppLayout";
import { CenteredScreen } from "@/components/layout/CenteredScreen";
import { ServerSwitcher } from "@/components/server/ServerSwitcher";
import { useAuthStore } from "@/lib/store/authStore";
import { useServerStore } from "@/lib/store/serverStore";
import Downloads from "@/pages/Downloads";
import Home from "@/pages/Home";
import Item from "@/pages/Item";
import Login from "@/pages/Login";
import Movies from "@/pages/Movies";
import Music from "@/pages/Music";
import Player from "@/pages/Player";
import Search from "@/pages/Search";
import Settings from "@/pages/Settings";
import Setup from "@/pages/Setup";
import TvShows from "@/pages/TvShows";

/** Connection failure on startup or after switching: retry or pick another server. */
function ConnectionError() {
  const { t } = useTranslation();
  const error = useAuthStore((s) => s.error);
  const restore = useAuthStore((s) => s.restore);
  const hasServers = useServerStore((s) => s.servers.length > 0);
  return (
    <CenteredScreen>
      {error && <ErrorAlert error={error} onRetry={() => void restore()} />}
      {hasServers && (
        <>
          <ServerSwitcher />
          {/* Lets the user fix a wrong address or remove the server. */}
          <details>
            <summary className="cursor-pointer text-sm text-muted-foreground">
              {t("settings.servers")}
            </summary>
            <div className="mt-3">
              <Settings />
            </div>
          </details>
        </>
      )}
    </CenteredScreen>
  );
}

function AppRoutes() {
  const { t } = useTranslation();
  const status = useAuthStore((s) => s.status);

  if (status === "loading") {
    return (
      <div role="status" className="flex h-full items-center justify-center text-muted-foreground">
        {t("common.loading")}
      </div>
    );
  }

  const fallback =
    status === "noServer" ? "/setup" : status === "signedOut" ? "/login" : "/";

  return (
    <Routes>
      <Route path="/servers/new" element={<Setup />} />
      {status === "noServer" && <Route path="/setup" element={<Setup />} />}
      {(status === "signedOut" || status === "signedIn") && (
        <Route path="/login" element={<Login />} />
      )}
      {status === "error" && <Route path="/" element={<ConnectionError />} />}
      {/* Outside the layout: the player uses the whole window. */}
      {status === "signedIn" && <Route path="/play/:id" element={<Player />} />}
      {status === "signedIn" && (
        <Route element={<AppLayout />}>
          <Route index element={<Home />} />
          <Route path="movies" element={<Movies />} />
          <Route path="tv" element={<TvShows />} />
          <Route path="music" element={<Music />} />
          <Route path="search" element={<Search />} />
          <Route path="item/:id" element={<Item />} />
          <Route path="downloads" element={<Downloads />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      )}
      <Route path="*" element={<Navigate to={fallback} replace />} />
    </Routes>
  );
}

export default function App() {
  useEffect(() => {
    void useAuthStore.getState().restore();
  }, []);

  return (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  );
}
