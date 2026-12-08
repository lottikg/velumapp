import { ArrowLeft, Info } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Diagnostics } from "@/components/player/Diagnostics";
import { VideoPlayer } from "@/components/player/VideoPlayer";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePlayer } from "@/hooks/usePlayer";
import { useQuery } from "@/hooks/useQuery";
import { fetchItem } from "@/lib/jellyfin/items";
import { titleOf } from "@/lib/utils/media";

const OFF = "off";

/** Playback prototype: native controls plus subtitles and diagnostics. */
export default function Player() {
  const { id = "" } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const video = useRef<HTMLVideoElement>(null);
  const [subtitle, setSubtitle] = useState<number | null>(null);
  const [showInfo, setShowInfo] = useState(false);

  // Not cached: the resume position must be current.
  const [visit] = useState(() => Date.now());
  const item = useQuery(`play|${id}|${visit}`, (context) => fetchItem(context, id));
  const startTicks = item.data ? (item.data.UserData?.PlaybackPositionTicks ?? 0) : null;
  const player = usePlayer(id, startTicks);

  // Where to resume if the stream has to be requested again.
  const resumeAt = useRef(0);
  const onFatalError = (detail: string) => {
    resumeAt.current = Math.round((video.current?.currentTime ?? 0) * 10_000_000);
    if (player.canFallback && player.playback?.method === "DirectPlay") player.fallback();
    else player.fail({ kind: "unplayable", message: detail });
  };

  const error = item.error ?? player.error;

  return (
    <div className="flex h-full flex-col bg-black">
      <header className="flex items-center gap-3 p-2">
        <Button variant="ghost" onClick={() => navigate(-1)}>
          <ArrowLeft />
          {t("common.back")}
        </Button>
        <h1 className="min-w-0 flex-1 truncate font-medium">
          {item.data && [titleOf(item.data), item.data.SeriesName && item.data.Name]
            .filter(Boolean)
            .join(" · ")}
        </h1>
        {!!player.playback?.subtitles.length && (
          <Select
            value={subtitle === null ? OFF : String(subtitle)}
            onValueChange={(value) => setSubtitle(value === OFF ? null : Number(value))}
          >
            <SelectTrigger aria-label={t("player.subtitles")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value={OFF}>{t("player.noSubtitles")}</SelectItem>
              {player.playback.subtitles.map((track) => (
                <SelectItem key={track.index} value={String(track.index)}>
                  {track.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Button
          variant={showInfo ? "secondary" : "ghost"}
          size="icon"
          aria-pressed={showInfo}
          aria-label={t("player.diagnostics")}
          title={t("player.diagnostics")}
          onClick={() => setShowInfo((v) => !v)}
        >
          <Info />
        </Button>
      </header>

      <div className="relative min-h-0 flex-1">
        {error ? (
          <div className="mx-auto max-w-md p-6">
            <ErrorAlert error={error} onRetry={item.error ? item.retry : player.retry} />
          </div>
        ) : player.playback ? (
          <VideoPlayer
            key={player.playback.baseUrl}
            playback={player.playback}
            videoRef={video}
            startTicks={resumeAt.current || (startTicks ?? 0)}
            subtitle={subtitle}
            onFatalError={onFatalError}
          />
        ) : (
          <p role="status" className="p-8 text-center text-muted-foreground">
            {t("common.loading")}
          </p>
        )}
        {showInfo && player.playback && (
          <div className="absolute top-2 right-2">
            <Diagnostics playback={player.playback} videoRef={video} />
          </div>
        )}
      </div>
    </div>
  );
}
