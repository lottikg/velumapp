import { Cast, LoaderCircle, Pause, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { useCastPosition } from "@/hooks/useCastPosition";
import { castCommand } from "@/lib/cast/commands";
import { isActive, useCastStore } from "@/lib/store/castStore";
import { formatDuration } from "@/lib/utils/media";

/** Mini player shown while browsing; opens the remote control. */
export function CastBar() {
  const { t } = useTranslation();
  const device = useCastStore((s) => s.device);
  const media = useCastStore((s) => s.media);
  const status = useCastStore((s) => s.status);
  const position = useCastPosition();

  if (!device || !media || status?.state === "ended") return null;
  const paused = status?.state === "paused";

  return (
    <aside aria-label={t("cast.remote")} className="flex items-center gap-3 border-t bg-card px-4 py-2">
      <Link to="/remote" className="flex min-w-0 flex-1 items-center gap-3">
        <Cast className="size-5 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{media.title}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {device.name} · {t(`cast.state.${status?.state ?? "connecting"}`)}
            {isActive(status) && ` · ${formatDuration(position * 10_000_000)}`}
          </span>
        </span>
      </Link>
      {isActive(status) ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t(paused ? "player.play" : "player.pause")}
          onClick={() => void castCommand({ type: paused ? "play" : "pause" }).catch(() => {})}
        >
          {paused ? <Play /> : <Pause />}
        </Button>
      ) : (
        !status && <LoaderCircle className="size-5 animate-spin" aria-hidden />
      )}
    </aside>
  );
}
