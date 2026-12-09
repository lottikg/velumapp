import {
  Cast,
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
import { castCommand } from "@/lib/cast/commands";
import { useSlider } from "@/hooks/useSlider";
import { ErrorAlert } from "@/components/ErrorAlert";
import { MediaImage } from "@/components/media/MediaImage";
import { posterUrl } from "@/lib/downloads/commands";
import { useAuthStore } from "@/lib/store/authStore";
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
  const online = useAuthStore((s) => s.status === "signedIn");
  const device = useCastStore((s) => s.device);
  const tv = useCastStore((s) => (s.status && s.status.loadId === s.track?.loadId ? s.status : null));
  // The volume belongs to the television while a song plays there.
  const [tvVolume, dragTvVolume] = useSlider(tv?.volume ?? 1, (level) =>
    void castCommand({ type: "volume", level }).catch(() => {}),
  );
  if (!track) return null;
  const onTv = !!device;
  const silent = onTv ? (tv?.muted ?? false) : muted;
  const level = onTv ? tvVolume : volume;
  const mute = () =>
    onTv ? void castCommand({ type: "muted", muted: !silent }).catch(() => {}) : toggleMuted();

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
          // Without the server there is no album page to open.
          onClick={(event) => !online && event.preventDefault()}
          className="flex w-1/4 min-w-0 items-center gap-3"
        >
          {track.local && !online ? (
            <img
              src={posterUrl(track.local.downloadId)}
              alt=""
              className="size-12 shrink-0 rounded object-cover"
            />
          ) : (
            <MediaImage
              image={track.image}
              width={96}
              placeholder="music"
              className="size-12 shrink-0 rounded"
            />
          )}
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
          {device && (
            <span
              title={t("music.onDevice", { name: device.name })}
              className="flex items-center gap-1 text-xs text-primary-hover"
            >
              <Cast className="size-4" aria-hidden />
              <span className="hidden max-w-24 truncate xl:inline">{device.name}</span>
            </span>
          )}
          {track.format && (
            <span title={track.format.detail} className="hidden xl:inline">
              <FormatBadge format={track.format} />
            </span>
          )}
          {button(t("music.queue"), () => setQueueOpen(true), <ListMusic />)}
          {button(
            t(silent ? "player.unmute" : "player.mute"),
            mute,
            silent || level === 0 ? <VolumeX /> : <Volume2 />,
          )}
          <input
            type="range"
            className="player-range w-20"
            aria-label={t("player.volume")}
            min={0}
            max={1}
            step={0.05}
            value={silent ? 0 : level}
            onChange={(event) =>
              onTv ? dragTvVolume(Number(event.target.value)) : setVolume(Number(event.target.value))
            }
            style={{ background: fill((silent ? 0 : level) * 100) }}
          />
          {button(t("music.close"), stop, <X />)}
        </div>
      </div>
      {queueOpen && <QueueDialog onClose={() => setQueueOpen(false)} />}
    </aside>
  );
}
