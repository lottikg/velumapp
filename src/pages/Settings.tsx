import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { DownloadFolder } from "@/components/download/DownloadFolder";
import { LanguageSelect } from "@/components/LanguageSelect";
import { SubtitleStyleForm } from "@/components/player/SubtitleStyleForm";
import { ServerCard } from "@/components/server/ServerCard";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuthStore } from "@/lib/store/authStore";
import { useServerStore } from "@/lib/store/serverStore";
import { useUiStore } from "@/lib/store/uiStore";
import { About } from "@/components/update/About";

export default function Settings() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const servers = useServerStore((s) => s.servers);
  const activeServerId = useServerStore((s) => s.activeServerId);
  const autoSkip = useUiStore((s) => s.autoSkip);
  const setAutoSkip = useUiStore((s) => s.setAutoSkip);
  const offlineMode = useUiStore((s) => s.offlineMode);
  const online = useAuthStore((s) => s.status === "signedIn");

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t("settings.servers")}</h2>
          <Button onClick={() => navigate("/servers/new")}>
            <Plus />
            {t("server.add")}
          </Button>
        </div>
        {servers.map((server) => (
          <ServerCard key={server.id} server={server} active={server.id === activeServerId} />
        ))}
      </section>
      {/* Only reachable with a session; offline mode is left from its own screen. */}
      {online && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t("settings.connection")}</h2>
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <Label htmlFor="offline-mode">{t("settings.offlineMode")}</Label>
              <p className="text-xs text-muted-foreground">{t("settings.offlineModeHint")}</p>
            </div>
            <Switch
              id="offline-mode"
              checked={offlineMode}
              onCheckedChange={(enabled) => void useAuthStore.getState().setOffline(enabled)}
            />
          </div>
        </section>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t("settings.playback")}</h2>
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor="auto-skip">{t("settings.autoSkip")}</Label>
            <p className="text-xs text-muted-foreground">{t("settings.autoSkipHint")}</p>
          </div>
          <Switch id="auto-skip" checked={autoSkip} onCheckedChange={setAutoSkip} />
        </div>
        <h3 className="mt-3 font-medium">{t("subtitleStyle.title")}</h3>
        <SubtitleStyleForm />
      </section>
      <DownloadFolder />
      <section className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{t("common.language")}</h2>
        <LanguageSelect />
      </section>
      <About />
    </div>
  );
}
