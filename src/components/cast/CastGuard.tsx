import { Cast } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";
import { CenteredScreen } from "@/components/layout/CenteredScreen";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/hooks/useDownloads";
import { usePlayOnDevice } from "@/hooks/usePlayOnDevice";
import { castProblem, type CastProblem } from "@/lib/cast/download";
import { listDownloads } from "@/lib/downloads/commands";
import { useAuthStore } from "@/lib/store/authStore";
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
  const { id = "" } = useParams();
  const account = useAccount();
  const device = useCastStore((s) => s.device);
  const [problem, setProblem] = useState<CastProblem | null>(null);
  const signedIn = useAuthStore((s) => s.status === "signedIn");
  const { serverId, userId } = account ?? {};
  useEffect(() => {
    if (!device || !serverId || !userId) return;
    void listDownloads(serverId, userId)
      .then((list) => list.find((d) => d.id === id))
      .then((download) => setProblem(download ? castProblem(download) : null))
      .catch(() => {});
  }, [device, serverId, userId, id]);
  if (!device) return children;
  // Casting needs the session, as does knowing whether the file can be cast.
  const message = !signedIn
    ? "cast.offlineBlocked"
    : problem
      ? "cast.offlineBlockedCannot"
      : "cast.offlineBlockedCan";
  return (
    <CenteredScreen>
      <Cast className="mx-auto size-10 text-primary" aria-hidden />
      <p className="text-center">{t(message, { name: device.name })}</p>
      {signedIn && problem && (
        <p className="text-center text-sm text-muted-foreground">
          {t(`cast.downloadProblem.${problem}`)}
        </p>
      )}
      <Button onClick={() => useCastStore.getState().disconnect()}>
        {t("cast.watchHere")}
      </Button>
      <Button variant="ghost" onClick={() => navigate(-1)}>
        {t("common.back")}
      </Button>
    </CenteredScreen>
  );
}
