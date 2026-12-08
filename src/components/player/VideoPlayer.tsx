import { useEffect, useRef, useState, type RefObject } from "react";
import type { ActivePlayback } from "@/hooks/usePlayer";
import { useProgressReporting, type CreateReporter } from "@/hooks/useProgressReporting";
import { SubtitleOverlay } from "./SubtitleOverlay";

const TICKS_PER_SECOND = 10_000_000;

interface Props {
  createReporter: CreateReporter;
  playback: ActivePlayback;
  videoRef: RefObject<HTMLVideoElement | null>;
  startTicks: number;
  subtitle: number | null;
  volume: number;
  muted: boolean;
  rate: number;
  controlsVisible: boolean;
  onFatalError: (detail: string) => void;
}

/** HTML5 video, with hls.js for converted streams. */
export function VideoPlayer({ createReporter, playback, videoRef, startTicks, subtitle, volume, muted, rate, controlsVisible, onFatalError }: Props) {
  const url = playback.baseUrl + playback.path;
  // Fixed for the life of this player: later changes must not reload the video.
  const [start] = useState(() => startTicks / TICKS_PER_SECOND);
  const onError = useRef(onFatalError);
  onError.current = onFatalError;
  // Declared first, so it reads the video before the source is torn down.
  useProgressReporting(videoRef, createReporter, playback, subtitle);

  useEffect(() => {
    const video = videoRef.current!;
    let destroy: (() => void) | undefined;
    let cancelled = false;

    const native = () => {
      video.src = url;
      if (start > 0) {
        video.addEventListener("loadedmetadata", () => (video.currentTime = start), { once: true });
      }
    };

    if (playback.hls) {
      // Loaded on demand: most direct plays never need it.
      void import("hls.js").then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) return native();
        const hls = new Hls({ startPosition: start || -1 });
        let recovered = false;
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (!data.fatal) return;
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
            recovered = true;
            hls.recoverMediaError();
          } else {
            onError.current(`${data.type}: ${data.details}`);
          }
        });
        hls.loadSource(url);
        hls.attachMedia(video);
        destroy = () => hls.destroy();
      });
    } else {
      native();
    }

    return () => {
      cancelled = true;
      destroy?.();
      video.removeAttribute("src");
      video.load();
    };
  }, [url, playback.hls, start, videoRef]);

  const showSubtitle = () => {
    for (const track of Array.from(videoRef.current!.textTracks)) {
      // "hidden" loads and times the cues; SubtitleOverlay draws them.
      track.mode = track.id === String(subtitle) ? "hidden" : "disabled";
    }
  };
  useEffect(showSubtitle, [subtitle, videoRef]);

  useEffect(() => {
    videoRef.current!.volume = volume;
    videoRef.current!.muted = muted;
  }, [volume, muted, videoRef]);

  useEffect(() => {
    // Loading a source resets the rate to the default one, so set both.
    videoRef.current!.defaultPlaybackRate = rate;
    videoRef.current!.playbackRate = rate;
  }, [rate, videoRef]);

  return (
    <>
    <video
      ref={videoRef}
      className="size-full bg-black"
      // Needed to load subtitle tracks from the proxy's origin.
      crossOrigin="anonymous"
      autoPlay
      playsInline
      // Attaching a stream may reset the tracks, e.g. after an audio switch.
      onLoadedMetadata={showSubtitle}
      onError={() => {
        const error = videoRef.current?.error;
        if (error && !playback.hls) onError.current(`${error.code}: ${error.message}`);
      }}
    >
      {playback.subtitles.map((track) => (
        <track
          key={track.index}
          id={String(track.index)}
          kind="subtitles"
          label={track.label}
          srcLang={track.language}
          src={playback.baseUrl + track.path}
        />
      ))}
    </video>
    <SubtitleOverlay videoRef={videoRef} subtitle={subtitle} raised={controlsVisible} />
    </>
  );
}
