import { ArrowLeft, Wifi } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { MusicBar } from "@/components/music/MusicBar";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/lib/store/authStore";
import Downloads from "./Downloads";

/** The downloads, reachable when the server is not, or when offline mode is on. */
export default function Offline() {
  const { t } = useTranslation();
  const chosen = useAuthStore((s) => s.status === "offline");
  const [leaving, setLeaving] = useState(false);
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-6">
        <header className="flex items-center gap-3">
          {!chosen && (
            <Button asChild variant="ghost">
              <Link to="/">
                <ArrowLeft />
                {t("common.back")}
              </Link>
            </Button>
          )}
          <h1 className="text-xl font-semibold">
            {t(chosen ? "settings.offlineTitle" : "nav.downloads")}
          </h1>
          {chosen && (
            <Button
              className="ml-auto"
              variant="outline"
              disabled={leaving}
              onClick={() => {
                setLeaving(true);
                void useAuthStore.getState().setOffline(false);
              }}
            >
              <Wifi />
              {t("settings.goOnline")}
            </Button>
          )}
        </header>
        {chosen && <p className="text-sm text-muted-foreground">{t("settings.offlineNotice")}</p>}
        <Downloads />
      </div>
      <MusicBar />
    </div>
  );
}
