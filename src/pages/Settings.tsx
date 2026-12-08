import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { LanguageSelect } from "@/components/LanguageSelect";
import { ServerCard } from "@/components/server/ServerCard";
import { Button } from "@/components/ui/button";
import { useServerStore } from "@/lib/store/serverStore";

export default function Settings() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const servers = useServerStore((s) => s.servers);
  const activeServerId = useServerStore((s) => s.activeServerId);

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
      <section className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{t("common.language")}</h2>
        <LanguageSelect />
      </section>
    </div>
  );
}
