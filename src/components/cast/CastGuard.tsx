import { Cast } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";
import { CenteredScreen } from "@/components/layout/CenteredScreen";
import { Button } from "@/components/ui/button";
import { usePlayOnDevice } from "@/hooks/usePlayOnDevice";
import { useCastStore } from "@/lib/store/castStore";

function SendToDevice() {
  const { id = "" } = useParams();
  const playOnDevice = usePlayOnDevice();
  useEffect(() => playOnDevice(id, true), [id]);
  return null;
}

/** Keeps the local player closed while a television is in use. */
export function CastGuard({ children }: { children: ReactNode }) {
  const connected = useCastStore((s) => !!s.device);
  return connected ? <SendToDevice /> : children;
}

/** Watching a download here means disconnecting; casting it is the download's own button. */
export function OfflineCastGuard({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const device = useCastStore((s) => s.device);
  if (!device) return children;
  return (
    <CenteredScreen>
      <Cast className="mx-auto size-10 text-primary" aria-hidden />
      <p className="text-center">{t("cast.offlineBlocked", { name: device.name })}</p>
      <Button onClick={() => useCastStore.getState().disconnect()}>
        {t("cast.watchHere")}
      </Button>
      <Button variant="ghost" onClick={() => navigate(-1)}>
        {t("common.back")}
      </Button>
    </CenteredScreen>
  );
}
