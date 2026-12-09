/** Describes a track's file: format, and the quality figure that matters for it. */
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models/base-item-dto";

export interface AudioFormat {
  label: string;
  /** E.g. "24-bit · 96 kHz" for lossless, "320 kbps" for lossy. */
  detail: string;
  lossless: boolean;
}

const LOSSLESS = ["flac", "alac", "wav", "pcm", "aiff", "ape", "wavpack", "dsd"];

export function audioFormat(item: BaseItemDto): AudioFormat | null {
  const source = item.MediaSources?.[0];
  const stream = source?.MediaStreams?.find((s) => s.Type === "Audio");
  const codec = (stream?.Codec ?? source?.Container ?? "").toLowerCase().split(",")[0];
  if (!codec) return null;
  const lossless = LOSSLESS.some((name) => codec.startsWith(name));
  const label = codec.startsWith("pcm") ? "WAV" : codec.toUpperCase();
  const parts = lossless
    ? [
        stream?.BitDepth && `${stream.BitDepth}-bit`,
        stream?.SampleRate && `${stream.SampleRate / 1000} kHz`,
      ]
    : [stream?.BitRate && `${Math.round(stream.BitRate / 1000)} kbps`];
  return { label, detail: parts.filter(Boolean).join(" · "), lossless };
}
