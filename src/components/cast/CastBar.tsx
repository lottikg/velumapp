import { listen } from "@tauri-apps/api/event";
import { Cast, Pause, Play, Square, X } from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { castCommand, getCastStatus, type CastStatus } from "@/lib/cast/commands";
import { useCastStore } from "@/lib/store/castStore";
import { formatDuration } from "@/lib/utils/media";

/** What is playing on the television, with the basic controls. */
export function CastBar() {
  const { t } = useTranslation();
  const status = useCastStore((s) => s.status);
  const setStatus = useCastStore((s) => s.setStatus);

  useEffect(() => {
    getCastStatus().then(
      (current) => current && current.state !== "ended" && setStatus(current),
      () => {},
    );
    const unlisten = listen<CastStatus>("cast-status", (event) => setStatus(event.payload));
    return () => void unlisten.then((stop) => stop()).catch(() => {});
  }, [setStatus]);

  if (!status || status.state === "ended") return null;
  const failed = status.state === "failed";
  const paused = status.state === "paused";

  return (
    <aside
      aria-label={t("cast.title")}
      className="flex items-center gap-3 border-t bg-card px-4 py-2"
    >
      <Cast className="size-5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{status.title}</p>
        <p role="status" className="truncate text-xs text-muted-foreground">
          {status.deviceName} · {t(`cast.state.${status.state}`)}
          {failed ? (
            // Shown as is: it identifies the problem when reporting it.
            status.detail && ` (${status.detail})`
          ) : (
            <> · {formatDuration(status.currentTime * 10_000_000)}</>
          )}
        </p>
      </div>
      {failed ? (
        <Button variant="ghost" size="icon" aria-label={t("cast.close")} onClick={() => setStatus(null)}>
          <X />
        </Button>
      ) : (
        <>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t(paused ? "player.play" : "player.pause")}
            onClick={() => void castCommand(paused ? "play" : "pause").catch(() => {})}
          >
            {paused ? <Play /> : <Pause />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("cast.stop")}
            title={t("cast.stop")}
            onClick={() => void castCommand("stop").catch(() => {})}
          >
            <Square />
          </Button>
        </>
      )}
    </aside>
  );
}
