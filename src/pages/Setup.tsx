import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { CenteredScreen } from "@/components/layout/CenteredScreen";
import { ServerForm } from "@/components/server/ServerForm";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useServerStore } from "@/lib/store/serverStore";

/** Onboarding for the first server; also used to add more. */
export default function Setup() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const first = useServerStore((s) => s.servers.length === 0);

  return (
    <CenteredScreen>
      {!first && (
        <Button variant="ghost" className="self-start" onClick={() => navigate("/")}>
          <ArrowLeft />
          {t("common.back")}
        </Button>
      )}
      <div className="text-center">
        <h1 className="text-2xl font-semibold">
          {t(first ? "setup.welcome" : "setup.addTitle")}
        </h1>
        <p className="mt-1 text-muted-foreground">{t("setup.subtitle")}</p>
      </div>
      <Card>
        <CardContent>
          <ServerForm submitLabel={t("server.connect")} onSaved={() => navigate("/")} />
        </CardContent>
      </Card>
    </CenteredScreen>
  );
}
