import {
  ListMusic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ErrorAlert } from "@/components/ErrorAlert";
import { MediaImage } from "@/components/media/MediaImage";
import { Button } from "@/components/ui/button";
import { useCastStore } from "@/lib/store/castStore";
import { currentTrack, useMusicStore } from "@/lib/store/musicStore";
import { useUiStore } from "@/lib/store/uiStore";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/utils/media";
import { FormatBadge } from "./FormatBadge";
import { QueueDialog } from "./QueueDialog";

const clock = (seconds: number) => formatDuration(seconds * 10_000_000);

const fill = (percent: number) =>
  `linear-gradient(to right, var(--primary-hover) ${percent}%, rgb(255 255 255 / 0.2) ${percent}%)`;

export function MusicBar() {
  const { t } = useTranslation();
  const track = useMusicStore(currentTrack);
  const { playing, position, error, toggle, next, previous, seek, retry, stop } = useMusicStore();
  const { toggleShuffle, cycleRepeat } = useMusicStore();
  const { volume, muted, setVolume, toggleMuted, musicShuffle, musicRepeat } = useUiStore();
  const [queueOpen, setQueueOpen] = useState(false);
  const casting = useCastStore((s) => !!s.device);
  if (!track || casting) return null;

  const button = (label: string, onClick: () => void, icon: ReactNode, pressed?: boolean) => (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={cn(pressed && "text-primary-hover")}
      onClick={onClick}
    >
      {icon}
    </Button>
  );

  return (
    <aside aria-label={t("music.player")} className="border-t bg-card">
      {error && (
        <div className="px-4 pt-2">
          <ErrorAlert error={error} onRetry={retry} />
        </div>
      )}
      <div className="flex items-center gap-4 px-4 py-2">
        <Link
          to={`/item/${track.albumId ?? track.id}`}
          className="flex w-1/4 min-w-0 items-center gap-3"
        >
          <MediaImage image={track.image} width={96} placeholder="music" className="size-12 shrink-0 rounded" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{track.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{track.artist}</span>
          </span>
        </Link>

        <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
          <div className="flex items-center gap-2">
            {button(t("music.shuffle"), toggleShuffle, <Shuffle />, musicShuffle)}
            {button(t("music.previous"), previous, <SkipBack />)}
            <Button
              size="icon"
              className="rounded-full"
              aria-label={t(playing ? "player.pause" : "player.play")}
              onClick={toggle}
            >
              {playing ? <Pause /> : <Play />}
            </Button>
            {button(t("music.next"), next, <SkipForward />)}
            {button(
              t(`music.repeat.${musicRepeat}`),
              cycleRepeat,
              musicRepeat === "one" ? <Repeat1 /> : <Repeat />,
              musicRepeat !== "off",
            )}
          </div>
          <div className="flex w-full items-center gap-2 text-xs tabular-nums text-muted-foreground">
            <span className="w-10 text-right">{clock(position)}</span>
            <input
              type="range"
              className="player-range flex-1"
              aria-label={t("player.seek")}
              min={0}
              max={track.duration || 0}
              step="any"
              value={Math.min(position, track.duration)}
              onChange={(event) => seek(Number(event.target.value))}
              style={{ background: fill(track.duration ? (position / track.duration) * 100 : 0) }}
            />
            <span className="w-10">{clock(track.duration)}</span>
          </div>
        </div>

        <div className="flex w-1/4 items-center justify-end gap-2">
          {track.format && (
            <span title={track.format.detail} className="hidden xl:inline">
              <FormatBadge format={track.format} />
            </span>
          )}
          {button(t("music.queue"), () => setQueueOpen(true), <ListMusic />)}
          {button(
            t(muted ? "player.unmute" : "player.mute"),
            toggleMuted,
            muted || volume === 0 ? <VolumeX /> : <Volume2 />,
          )}
          <input
            type="range"
            className="player-range w-20"
            aria-label={t("player.volume")}
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(event) => setVolume(Number(event.target.value))}
            style={{ background: fill((muted ? 0 : volume) * 100) }}
          />
          {button(t("music.close"), stop, <X />)}
        </div>
      </div>
      {queueOpen && <QueueDialog onClose={() => setQueueOpen(false)} />}
    </aside>
  );
}
