import { Download } from "lucide-react";
import { lazy, Suspense, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { HashRouter, Link, Navigate, Route, Routes } from "react-router";
import { CastController } from "@/components/cast/CastController";
import { CastGuard, OfflineCastGuard } from "@/components/cast/CastGuard";
import { ErrorAlert } from "@/components/ErrorAlert";
import { LibraryWatcher } from "@/components/library/LibraryWatcher";
import { MusicEngine } from "@/components/music/MusicEngine";
import { AppLayout } from "@/components/layout/AppLayout";
import { CenteredScreen } from "@/components/layout/CenteredScreen";
import { ServerSwitcher } from "@/components/server/ServerSwitcher";
import { useUpdateCheck } from "@/components/update/UpdateNotice";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/hooks/useDownloads";
import { useAuthStore } from "@/lib/store/authStore";
import { useServerStore } from "@/lib/store/serverStore";
import Home from "@/pages/Home";
import Login from "@/pages/Login";
import Setup from "@/pages/Setup";

// Screens other than the first one load when first visited, keeping the start light.
const Downloads = lazy(() => import("@/pages/Downloads"));
const Item = lazy(() => import("@/pages/Item"));
const Movies = lazy(() => import("@/pages/Movies"));
const Music = lazy(() => import("@/pages/Music"));
const Offline = lazy(() => import("@/pages/Offline"));
const OfflinePlayer = lazy(() => import("@/pages/OfflinePlayer"));
const Player = lazy(() => import("@/pages/Player"));
const Remote = lazy(() => import("@/pages/Remote"));
const Search = lazy(() => import("@/pages/Search"));
const Settings = lazy(() => import("@/pages/Settings"));
const TvShows = lazy(() => import("@/pages/TvShows"));

/** Connection failure on startup or after switching: retry or pick another server. */
function ConnectionError() {
  const { t } = useTranslation();
  const error = useAuthStore((s) => s.error);
  const restore = useAuthStore((s) => s.restore);
  const hasServers = useServerStore((s) => s.servers.length > 0);
  const account = useAccount();
  return (
    <CenteredScreen>
      {error && <ErrorAlert error={error} onRetry={() => void restore()} />}
      {account && (
        <Button asChild variant="outline">
          <Link to="/offline">
            <Download />
            {t("downloads.viewOffline")}
          </Link>
        </Button>
      )}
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
    <>
    {status === "signedIn" && <CastController />}
    {status === "signedIn" && <LibraryWatcher />}
    {/* Also without the server, to play what was downloaded. */}
    {(status === "signedIn" || status === "error" || status === "offline") && <MusicEngine />}
    {/* Local files: the wait is a few milliseconds, so there is nothing to show meanwhile. */}
    <Suspense fallback={null}>
    <Routes>
      <Route path="/servers/new" element={<Setup />} />
      {status === "noServer" && <Route path="/setup" element={<Setup />} />}
      {(status === "signedOut" || status === "signedIn") && (
        <Route path="/login" element={<Login />} />
      )}
      {status === "error" && <Route path="/" element={<ConnectionError />} />}
      {status === "error" && <Route path="/offline" element={<Offline />} />}
      {status === "offline" && <Route path="/" element={<Offline />} />}
      <Route
        path="/play-offline/:id"
        element={
          <OfflineCastGuard>
            <OfflinePlayer />
          </OfflineCastGuard>
        }
      />
      {/* Outside the layout: the player uses the whole window. */}
      {status === "signedIn" && (
        <Route
          path="/play/:id"
          element={
            <CastGuard>
              <Player />
            </CastGuard>
          }
        />
      )}
      {status === "signedIn" && <Route path="/remote" element={<Remote />} />}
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
    </Suspense>
    </>
  );
}

export default function App() {
  useUpdateCheck();
  useEffect(() => {
    void useAuthStore.getState().restore();
  }, []);

  return (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  );
}
