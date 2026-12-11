import { ArrowLeft, AudioLines, Captions, Gauge, Info, LoaderCircle, SkipForward } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { PlayerCastButton } from "@/components/cast/PlayerCastButton";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Diagnostics } from "@/components/player/Diagnostics";
import { PlayerControls, SEEK_SECONDS } from "@/components/player/PlayerControls";
import { SubtitleStyleForm } from "@/components/player/SubtitleStyleForm";
import { TrackMenu } from "@/components/player/TrackMenu";
import { VideoPlayer } from "@/components/player/VideoPlayer";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useFullscreen } from "@/hooks/useFullscreen";
import type { ActivePlayback } from "@/hooks/usePlayer";
import type { CreateReporter } from "@/hooks/useProgressReporting";
import { useVideoState } from "@/hooks/useVideoState";
import { audioTracks } from "@/lib/jellyfin/playback";
import { segmentAt, type Segment } from "@/lib/jellyfin/segments";
import { useUiStore } from "@/lib/store/uiStore";
import { cn } from "@/lib/utils";
import type { AppError } from "@/lib/utils/errors";
import { actionFor, nextOf } from "@/lib/utils/playerKeys";

const OFF = "off";
const HIDE_AFTER_MS = 3000;
const VOLUME_STEP = 0.05;
const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/** Short on-screen confirmation of a keyboard action. */
function useNotice() {
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 1500);
    return () => clearTimeout(timer);
  }, [notice]);
  return [notice, setNotice] as const;
}

/** Controls fade out while playing without mouse or keyboard activity. */
function useIdle() {
  const [idle, setIdle] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wake = useCallback(() => {
    setIdle(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setIdle(true), HIDE_AFTER_MS);
  }, []);
  useEffect(() => {
    wake();
    return () => clearTimeout(timer.current);
  }, [wake]);
  return { idle, wake };
}

interface Props {
  title: string;
  /** `null` while being prepared. */
  playback: ActivePlayback | null;
  startTicks: number;
  error: AppError | null;
  onRetry: () => void;
  segments: Segment[];
  createReporter: CreateReporter;
  /** The webview could not play the stream. */
  onUnplayable: (detail: string) => void;
  /** Absent when only one audio track is available. */
  onSelectAudio?: (index: number) => void;
  /** Item that can continue on a television; absent for downloads. */
  castItemId?: string;
  /** A download that can continue on a television, from the disk. */
  castDownloadId?: string;
}

/** The player itself, wherever the video comes from. */
export function PlayerScreen(props: Props) {
  const { playback, error, startTicks } = props;
  const { t } = useTranslation();
  const navigate = useNavigate();
  const video = useRef<HTMLVideoElement>(null);
  const [subtitle, setSubtitle] = useState<number | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  // Per visit: the next film starts at normal speed.
  const [rate, setRate] = useState(1);
  const [menuOpen, setMenuOpen] = useState(false);
  const [styling, setStyling] = useState(false);
  const [notice, setNotice] = useNotice();
  const { volume, muted, setVolume, toggleMuted } = useUiStore();
  const fullscreen = useFullscreen();
  const { idle, wake } = useIdle();

  const state = useVideoState(video, playback);
  const autoSkip = useUiStore((s) => s.autoSkip);
  // Each segment is skipped automatically once, so going back plays it.
  const skipped = useRef(new Set<Segment>());

  // Where to resume when the stream has to be requested again.
  const resumeAt = useRef<number | null>(null);
  const rememberPosition = () => {
    const seconds = video.current?.currentTime;
    // Zero before anything was loaded: keep the previous starting point.
    if (seconds) resumeAt.current = Math.round(seconds * 10_000_000);
  };
  const onFatalError = (detail: string) => {
    rememberPosition();
    props.onUnplayable(detail);
  };

  const audio = playback && props.onSelectAudio ? audioTracks(playback.source) : [];
  const subtitles = playback?.subtitles ?? [];

  const togglePlay = () => {
    const element = video.current;
    if (!element) return;
    if (element.paused) void element.play();
    else element.pause();
  };
  const seek = (seconds: number) => {
    const element = video.current;
    if (!element?.duration) return;
    element.currentTime = Math.min(element.duration, Math.max(0, seconds));
  };
  const segment = segmentAt(props.segments, state.time);
  const skip = (target: Segment) => seek(target.end);
  useEffect(() => {
    if (!segment || !autoSkip || state.paused || state.waiting) return;
    if (skipped.current.has(segment)) return;
    skipped.current.add(segment);
    skip(segment);
    setNotice(t(segment.kind === "intro" ? "player.skippedIntro" : "player.skippedCredits"));
  }, [segment, autoSkip, state.paused, state.waiting]);
  const selectAudio = (index: number) => {
    if (index === playback?.audioIndex) return;
    rememberPosition();
    props.onSelectAudio?.(index);
  };
  const subtitleLabel = (index: number | null) =>
    subtitles.find((s) => s.index === index)?.label ?? t("player.noSubtitles");

  const onKey = (event: KeyboardEvent) => {
    const action = actionFor(event);
    const target = event.target as HTMLElement;
    // Open menus handle their own keys; Space and Enter press a focused button.
    if (!action || menuOpen || styling || (event.key === " " && target.closest("button"))) return;
    event.preventDefault();
    wake();
    const element = video.current;
    switch (action) {
      case "togglePlay":
        return togglePlay();
      case "seekBack":
        return element && seek(element.currentTime - SEEK_SECONDS);
      case "seekForward":
        return element && seek(element.currentTime + SEEK_SECONDS);
      case "volumeUp":
      case "volumeDown": {
        const next = volume + (action === "volumeUp" ? VOLUME_STEP : -VOLUME_STEP);
        setVolume(next);
        return setNotice(`${t("player.volume")} ${Math.round(Math.min(1, Math.max(0, next)) * 100)}%`);
      }
      case "toggleMute":
        return toggleMuted();
      case "toggleFullscreen":
        return fullscreen.toggle();
      case "exitFullscreen":
        return fullscreen.exit();
      case "nextSubtitle": {
        if (!subtitles.length) return;
        const next = nextOf([null, ...subtitles.map((s) => s.index)], subtitle);
        setSubtitle(next);
        return setNotice(`${t("player.subtitles")}: ${subtitleLabel(next)}`);
      }
      case "nextAudio": {
        const current = playback?.audioIndex;
        if (audio.length < 2 || current == null) return;
        const next = nextOf(
          audio.map((a) => a.index),
          current,
        );
        selectAudio(next);
        return setNotice(`${t("player.audio")}: ${audio.find((a) => a.index === next)?.label}`);
      }
    }
  };
  const latestKey = useRef(onKey);
  latestKey.current = onKey;
  useEffect(() => {
    const listener = (event: KeyboardEvent) => latestKey.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const visible = !idle || state.paused || menuOpen || styling || showInfo || !!error;
  const overlay = cn(
    "absolute inset-x-0 z-10 transition-opacity duration-200",
    visible ? "opacity-100" : "pointer-events-none opacity-0",
  );

  return (
    <div
      className={cn("relative h-full overflow-hidden bg-black", !visible && "cursor-none")}
      onMouseMove={wake}
      // Mouse clicks must not move focus away from the shortcuts.
      onMouseDown={(event) => {
        if ((event.target as HTMLElement).closest("button")) event.preventDefault();
      }}
    >
      <div className="absolute inset-0" onClick={togglePlay} onDoubleClick={fullscreen.toggle}>
        {!error && playback && (
          <VideoPlayer
            key={playback.baseUrl}
            createReporter={props.createReporter}
            playback={playback}
            videoRef={video}
            startTicks={resumeAt.current ?? startTicks}
            subtitle={subtitle}
            volume={volume}
            muted={muted}
            rate={rate}
            controlsVisible={visible}
            onFatalError={onFatalError}
          />
        )}
      </div>

      {!error && (!playback || state.waiting) && (
        <div role="status" className="pointer-events-none absolute inset-0 grid place-items-center">
          <LoaderCircle className="size-10 animate-spin" />
          <span className="sr-only">{t("common.loading")}</span>
        </div>
      )}

      <header className={cn(overlay, "top-0 flex items-center gap-3 bg-gradient-to-b from-black/80 p-2 pb-8")}>
        <Button variant="ghost" onClick={() => navigate(-1)}>
          <ArrowLeft />
          {t("common.back")}
        </Button>
        <h1 className="min-w-0 flex-1 truncate font-medium">
          {props.title}
        </h1>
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

      {error && (
        <div className="relative z-20 mx-auto max-w-md px-6 pt-20">
          <ErrorAlert error={error} onRetry={props.onRetry} />
        </div>
      )}

      {showInfo && playback && (
        <div className="absolute top-16 right-2 z-20">
          <Diagnostics playback={playback} videoRef={video} />
        </div>
      )}

      {notice && (
        <p role="status" className="absolute top-20 left-1/2 z-20 -translate-x-1/2 rounded-lg bg-black/80 px-4 py-2">
          {notice}
        </p>
      )}

      {!error && segment && (
        // Always visible during the segment, even with the controls hidden.
        <Button
          size="lg"
          className="absolute right-6 bottom-28 z-20"
          onClick={() => skip(segment)}
        >
          <SkipForward />
          {t(segment.kind === "intro" ? "player.skipIntro" : "player.skipCredits")}
        </Button>
      )}

      <Dialog open={styling} onOpenChange={setStyling}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{t("subtitleStyle.title")}</DialogTitle>
          </DialogHeader>
          <SubtitleStyleForm />
        </DialogContent>
      </Dialog>

      {!error && playback && (
        <div className={cn(overlay, "bottom-0 bg-gradient-to-t from-black/90")}>
          <PlayerControls
            state={state}
            volume={volume}
            muted={muted}
            fullscreen={fullscreen.fullscreen}
            onTogglePlay={togglePlay}
            onSeek={seek}
            onVolume={setVolume}
            onToggleMute={toggleMuted}
            onToggleFullscreen={fullscreen.toggle}
          >
            {audio.length > 1 && (
              <TrackMenu
                label={t("player.audio")}
                icon={<AudioLines />}
                value={String(playback.audioIndex)}
                options={audio.map((a) => ({ value: String(a.index), label: a.label }))}
                onChange={(value) => selectAudio(Number(value))}
                onOpenChange={setMenuOpen}
              />
            )}
            {subtitles.length > 0 && (
              <TrackMenu
                label={t("player.subtitles")}
                icon={<Captions />}
                value={subtitle === null ? OFF : String(subtitle)}
                options={[
                  { value: OFF, label: t("player.noSubtitles") },
                  ...subtitles.map((s) => ({ value: String(s.index), label: s.label })),
                ]}
                onChange={(value) => setSubtitle(value === OFF ? null : Number(value))}
                onOpenChange={setMenuOpen}
                action={{ label: t("subtitleStyle.title"), run: () => setStyling(true) }}
              />
            )}
            <TrackMenu
              label={t("player.speed")}
              icon={<Gauge />}
              value={String(rate)}
              options={RATES.map((r) => ({ value: String(r), label: `${r}×` }))}
              onChange={(value) => setRate(Number(value))}
              onOpenChange={setMenuOpen}
            />
            {(props.castItemId || props.castDownloadId) && (
              <PlayerCastButton
                itemId={props.castItemId ?? ""}
                downloadId={props.castDownloadId}
                onOpenChange={setMenuOpen}
                current={() => ({
                  // Before the video loads, where it was going to start.
                  startSeconds: video.current?.currentTime || startTicks / 10_000_000,
                  audioIndex: playback.audioIndex ?? undefined,
                  subtitleIndex: subtitle,
                })}
              />
            )}
          </PlayerControls>
        </div>
      )}
    </div>
  );
}
