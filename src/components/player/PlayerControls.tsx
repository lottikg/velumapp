import {
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { VideoState } from "@/hooks/useVideoState";
import { formatDuration } from "@/lib/utils/media";

export const SEEK_SECONDS = 10;
const TICKS_PER_SECOND = 10_000_000;

const clock = (seconds: number) => formatDuration(seconds * TICKS_PER_SECOND);

interface Props {
  state: VideoState;
  volume: number;
  muted: boolean;
  fullscreen: boolean;
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
  onVolume: (volume: number) => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  /** Audio, subtitle and speed menus. */
  children?: ReactNode;
}

export function PlayerControls(props: Props) {
  const { t } = useTranslation();
  const { state, volume, muted, fullscreen } = props;
  const percent = (value: number) => (state.duration ? (value / state.duration) * 100 : 0);

  const button = (label: string, onClick: () => void, icon: ReactNode) => (
    <Button variant="ghost" size="icon-lg" aria-label={label} title={label} onClick={onClick}>
      {icon}
    </Button>
  );

  return (
    <div className="flex flex-col gap-1 px-4 pt-8 pb-3">
      <input
        type="range"
        aria-label={t("player.seek")}
        aria-valuetext={clock(state.time)}
        min={0}
        max={state.duration || 0}
        step="any"
        value={Math.min(state.time, state.duration)}
        onChange={(event) => props.onSeek(Number(event.target.value))}
        className="player-range w-full"
        style={{
          background: `linear-gradient(to right,
            var(--primary-hover) ${percent(state.time)}%,
            rgb(255 255 255 / 0.45) ${percent(state.time)}% ${percent(state.buffered)}%,
            rgb(255 255 255 / 0.2) ${percent(state.buffered)}%)`,
        }}
      />
      <div className="flex items-center gap-1">
        {button(
          t(state.paused ? "player.play" : "player.pause"),
          props.onTogglePlay,
          state.paused ? <Play /> : <Pause />,
        )}
        {button(t("player.back10"), () => props.onSeek(state.time - SEEK_SECONDS), <RotateCcw />)}
        {button(t("player.forward10"), () => props.onSeek(state.time + SEEK_SECONDS), <RotateCw />)}
        {button(
          t(muted ? "player.unmute" : "player.mute"),
          props.onToggleMute,
          muted || volume === 0 ? <VolumeX /> : <Volume2 />,
        )}
        <input
          type="range"
          aria-label={t("player.volume")}
          min={0}
          max={1}
          step={0.05}
          value={muted ? 0 : volume}
          onChange={(event) => props.onVolume(Number(event.target.value))}
          className="player-range w-24"
          style={{
            background: `linear-gradient(to right, #fff ${(muted ? 0 : volume) * 100}%,
              rgb(255 255 255 / 0.2) ${(muted ? 0 : volume) * 100}%)`,
          }}
        />
        <span className="ml-3 text-sm tabular-nums">
          {clock(state.time)} / {clock(state.duration)}
        </span>
        <div className="ml-auto flex items-center gap-1">
          {props.children}
          {button(
            t(fullscreen ? "player.exitFullscreen" : "player.fullscreen"),
            props.onToggleFullscreen,
            fullscreen ? <Minimize /> : <Maximize />,
          )}
        </div>
      </div>
    </div>
  );
}
