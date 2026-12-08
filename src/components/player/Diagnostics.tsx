import { Check, Copy } from "lucide-react";
import { useEffect, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { ActivePlayback } from "@/hooks/usePlayer";

function describe(playback: ActivePlayback, video: HTMLVideoElement | null): [string, string][] {
  const streams = playback.source.MediaStreams ?? [];
  const source = streams.find((s) => s.Type === "Video");
  const audio = streams.find((s) => s.Type === "Audio" && s.Index === playback.audioIndex);
  const quality = video?.getVideoPlaybackQuality?.();
  return [
    ["method", playback.method],
    ["reasons", playback.reasons.join(", ") || "-"],
    ["container", playback.source.Container ?? "-"],
    ["video", source ? `${source.Codec} ${source.Width}x${source.Height}` : "-"],
    ["audio", audio ? `#${audio.Index} ${audio.Language} ${audio.Codec} ${audio.Channels}ch` : "-"],
    ["decoded", video?.videoWidth ? `${video.videoWidth}x${video.videoHeight}` : "-"],
    ["frames", quality ? `${quality.droppedVideoFrames} / ${quality.totalVideoFrames}` : "-"],
    ["subtitles", String(playback.subtitles.length)],
    ["webview", navigator.userAgent],
  ];
}

/** Prototype aid: shows how the stream is being played. Not translated on purpose. */
export function Diagnostics({
  playback,
  videoRef,
}: {
  playback: ActivePlayback;
  videoRef: RefObject<HTMLVideoElement | null>;
}) {
  const { t } = useTranslation();
  const [, tick] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const rows = describe(playback, videoRef.current);
  const copy = () => {
    const text = rows.map(([name, value]) => `${name}: ${value}`).join("\n");
    void navigator.clipboard.writeText(text).then(() => setCopied(true));
  };

  return (
    <div className="w-96 rounded-lg border bg-popover/95 p-3 text-xs select-text">
      <dl className="grid grid-cols-[5rem_1fr] gap-x-2 gap-y-1">
        {rows.map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <Button size="xs" variant="outline" className="mt-2" onClick={copy}>
        {copied ? <Check /> : <Copy />}
        {t("player.copy")}
      </Button>
    </div>
  );
}
