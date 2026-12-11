import {
  AudioLines,
  Captions,
  Cast,
  ChevronDown,
  LoaderCircle,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useNavigate } from "react-router";
import { SubtitleSync } from "@/components/cast/SubtitleSync";
import { ErrorAlert } from "@/components/ErrorAlert";
import { MediaImage } from "@/components/media/MediaImage";
import { SEEK_SECONDS } from "@/components/player/PlayerControls";
import { SubtitleStyleForm } from "@/components/player/SubtitleStyleForm";
import { TrackMenu } from "@/components/player/TrackMenu";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCastPosition } from "@/hooks/useCastPosition";
import { useSlider } from "@/hooks/useSlider";
import { useSession } from "@/hooks/useQuery";
import { castCommand, type CastCommand } from "@/lib/cast/commands";
import { castKind } from "@/lib/cast/prepare";
import { segmentAt } from "@/lib/jellyfin/segments";
import { isActive, useCastStore } from "@/lib/store/castStore";
import { formatDuration } from "@/lib/utils/media";
import { actionFor, nextOf } from "@/lib/utils/playerKeys";

const OFF = "off";
const VOLUME_STEP = 0.05;
const send = (command: CastCommand) => void castCommand(command).catch(() => {});
const clock = (seconds: number) => formatDuration(seconds * 10_000_000);

/** Remote control of what is playing on the television. */
export default function Remote() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { context, serverId } = useSession();
  const { device, media, status, preparing, error } = useCastStore();
  const position = useCastPosition();
  const [styling, setStyling] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const active = isActive(status);
  const paused = status?.state === "paused";
  const duration = status?.duration ?? media?.runtimeSeconds ?? 0;
  const seek = (to: number) => send({ type: "seek", position: Math.min(duration, Math.max(0, to)) });
  const [shown, drag] = useSlider(Math.min(position, duration), seek);
  const [volume, dragVolume] = useSlider(status?.volume ?? 1, (level) =>
    send({ type: "volume", level }),
  );

  // Asks for the stream again and continues from here.
  const reload = (audioIndex = media?.audioIndex ?? undefined, subtitleIndex?: number | null) => {
    // Read at call time: this may run from a timer.
    const { media, status, play, playDownload } = useCastStore.getState();
    if (!media) return;
    const options = {
      startSeconds: status?.currentTime ?? position,
      audioIndex,
      subtitleIndex: subtitleIndex === undefined ? media.subtitleIndex : subtitleIndex,
    };
    if (media.downloadId) void playDownload(context, serverId, media.downloadId, options);
    else void play(context, serverId, media.itemId, options);
  };
  /** The device only has the track in use: turning it off is a command, another one is a new load. */
  const chooseSubtitle = (index: number | null) => {
    if (!media || index === media.subtitleIndex) return;
    if (index === null) return useCastStore.getState().hideSubtitle();
    reload(undefined, index);
  };
  const replay = (audioIndex: number) => {
    if (media && audioIndex !== media.audioIndex) reload(audioIndex);
  };

  const onKey = (event: KeyboardEvent) => {
    const action = actionFor(event);
    const target = event.target as HTMLElement;
    if (!action || menuOpen || styling || !media || !active) return;
    if (event.key === " " && target.closest("button")) return;
    event.preventDefault();
    switch (action) {
      case "togglePlay":
        return send({ type: paused ? "play" : "pause" });
      case "seekBack":
        return seek(position - SEEK_SECONDS);
      case "seekForward":
        return seek(position + SEEK_SECONDS);
      case "volumeUp":
        return dragVolume(Math.min(1, volume + VOLUME_STEP));
      case "volumeDown":
        return dragVolume(Math.max(0, volume - VOLUME_STEP));
      case "toggleMute":
        return send({ type: "muted", muted: !status!.muted });
      case "nextSubtitle":
        return chooseSubtitle(
          nextOf([null, ...media.subtitles.map((s) => s.index)], media.subtitleIndex),
        );
      case "nextAudio":
        if (media.audio.length < 2 || media.audioIndex === null) return;
        return replay(
          nextOf(
            media.audio.map((a) => a.index),
            media.audioIndex,
          ),
        );
    }
  };
  const latestKey = useRef(onKey);
  latestKey.current = onKey;
  useEffect(() => {
    const listener = (event: KeyboardEvent) => latestKey.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  if (!device || (!media && !preparing && !error)) return <Navigate to="/" replace />;
  const segment = media && active ? segmentAt(media.segments, position) : undefined;
  const loading =
    preparing || !status || ["connecting", "loading", "buffering"].includes(status.state);

  const button = (label: string, onClick: () => void, icon: React.ReactNode) => (
    <Button variant="ghost" size="icon-lg" aria-label={label} title={label} onClick={onClick}>
      {icon}
    </Button>
  );

  return (
    <div className="relative flex h-full flex-col overflow-y-auto">
      {media?.backdrop && (
        <div className="absolute inset-0" aria-hidden>
          <MediaImage image={media.backdrop} width={1920} className="size-full opacity-20" />
        </div>
      )}
      <header className="relative flex items-center gap-3 p-2">
        <Button variant="ghost" onClick={() => navigate("/", { replace: true })}>
          <ChevronDown />
          {t("cast.browse")}
        </Button>
        <p className="ml-auto flex items-center gap-2 pr-3 text-sm">
          <Cast className="size-4 text-primary-hover" aria-hidden />
          {t("cast.connected", { name: device.name })}
        </p>
      </header>

      <main className="relative mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-3 px-6 py-2">
        {media &&
          (media.posterSrc ? (
            <img
              src={media.posterSrc}
              alt=""
              draggable={false}
              className="aspect-[2/3] w-28 shrink-0 rounded-lg border object-cover"
            />
          ) : (
            <MediaImage image={media.poster} width={480} className="aspect-[2/3] w-28 shrink-0 rounded-lg border" />
          ))}
        <h1 className="text-center text-xl font-semibold">{media?.title}</h1>
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          {loading && !error && status?.state !== "failed" && (
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
          )}
          {!error && t(`cast.state.${preparing ? "loading" : (status?.state ?? "connecting")}`)}
          {status?.state === "failed" && status.detail && ` (${status.detail})`}
        </p>
        {error && <ErrorAlert error={error} />}

        {media && active && (
          <>
            <input
              type="range"
              className="player-range w-full"
              aria-label={t("player.seek")}
              min={0}
              max={Math.floor(duration)}
              step={1}
              value={Math.floor(shown)}
              onChange={(e) => drag(Number(e.target.value))}
              style={{
                background: `linear-gradient(to right, var(--primary) ${duration ? (shown / duration) * 100 : 0}%, rgb(255 255 255 / 0.25) 0)`,
              }}
            />
            <p className="flex w-full justify-between text-xs tabular-nums text-muted-foreground">
              <span>{clock(shown)}</span>
              <span>{clock(duration)}</span>
            </p>
            <div className="flex items-center gap-4">
              {button(t("player.back10"), () => seek(position - SEEK_SECONDS), <RotateCcw />)}
              <Button
                size="icon-lg"
                className="size-14 rounded-full"
                aria-label={t(paused ? "player.play" : "player.pause")}
                onClick={() => send({ type: paused ? "play" : "pause" })}
              >
                {paused ? <Play className="size-6" /> : <Pause className="size-6" />}
              </Button>
              {button(t("player.forward10"), () => seek(position + SEEK_SECONDS), <RotateCw />)}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {button(
                t(status!.muted ? "player.unmute" : "player.mute"),
                () => send({ type: "muted", muted: !status!.muted }),
                status!.muted ? <VolumeX /> : <Volume2 />,
              )}
              <input
                type="range"
                className="player-range w-32"
                aria-label={t("player.volume")}
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => dragVolume(Number(e.target.value))}
                style={{
                  background: `linear-gradient(to right, #fff ${volume * 100}%, rgb(255 255 255 / 0.25) 0)`,
                }}
              />
              {media.audio.length > 1 && (
                <TrackMenu
                  label={t("player.audio")}
                  icon={<AudioLines />}
                  value={String(media.audioIndex)}
                  options={media.audio.map((a) => ({ value: String(a.index), label: a.label }))}
                  onChange={(value) => replay(Number(value))}
                  onOpenChange={setMenuOpen}
                />
              )}
              {media.subtitles.length > 0 && (
                <TrackMenu
                  label={t("player.subtitles")}
                  icon={<Captions />}
                  value={media.subtitleIndex === null ? OFF : String(media.subtitleIndex)}
                  options={[
                    { value: OFF, label: t("player.noSubtitles") },
                    ...media.subtitles.map((s) => ({ value: String(s.index), label: s.label })),
                  ]}
                  onChange={(value) =>
                    chooseSubtitle(value === OFF ? null : Number(value))
                  }
                  onOpenChange={setMenuOpen}
                  action={{ label: t("subtitleStyle.title"), run: () => setStyling(true) }}
                />
              )}
              {button(t("cast.stop"), () => send({ type: "stop" }), <Square />)}
            </div>
            {media.subtitleIndex !== null && (
              <SubtitleSync
                key={castKind(media.method)}
                kind={castKind(media.method)}
                loaded={media.subtitleOffsets}
                onApply={(offset) => {
                  if (!useCastStore.getState().setSubtitleOffset(offset)) reload();
                }}
              />
            )}
            <p className="text-xs text-muted-foreground">
              {t(`cast.method.${castKind(media.method)}`)}
            </p>
            {segment && (
              <Button onClick={() => seek(segment.end)}>
                <SkipForward />
                {t(segment.kind === "intro" ? "player.skipIntro" : "player.skipCredits")}
              </Button>
            )}
          </>
        )}

        <Button variant="outline" onClick={() => useCastStore.getState().disconnect()}>
          {t("cast.disconnect")}
        </Button>
      </main>

      <Dialog open={styling} onOpenChange={setStyling}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{t("subtitleStyle.title")}</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">{t("cast.styleHint")}</p>
          <SubtitleStyleForm />
        </DialogContent>
      </Dialog>
    </div>
  );
}
