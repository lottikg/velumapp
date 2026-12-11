/** Decides how an item should be saved for offline playback. */
import type { MediaSourceInfo } from "@jellyfin/sdk/lib/generated-client/models/media-source-info";
import { fetchItem, type BaseItemDto, type Context } from "@/lib/jellyfin/items";
import { chromecastProfile } from "@/lib/jellyfin/deviceProfile";
import {
  audioTracks,
  remakingVideo,
  requestPlayback,
  type Playback,
} from "@/lib/jellyfin/playback";
import { fetchSegments } from "@/lib/jellyfin/segments";
import type { DownloadKind, NewDownload } from "./types";

export interface Plan {
  item: BaseItemDto;
  playback: Playback;
  kind: DownloadKind;
  /** Made for the Chromecast: what the television plays is saved, not what this app plays. */
  forTv: boolean;
}

/** Picks the wanted audio track of a source, or none to follow the server. */
export type ChooseAudio = (source: MediaSourceInfo) => number | undefined;

/** Same track by number, for a single item. */
export const byIndex =
  (index: number | undefined): ChooseAudio =>
  () =>
    index;

/** Same language across the episodes of a season. */
export const byLanguage =
  (language: string | undefined): ChooseAudio =>
  (source) =>
    language
      ? (source.MediaStreams ?? []).find((s) => s.Type === "Audio" && s.Language === language)
          ?.Index
      : undefined;

/**
 * The original file when the webview plays it with the wanted audio; otherwise
 * what the server would stream, saved segment by segment. The same rules as
 * online playback, so what plays there plays offline. With `forTv`, the Chromecast's rules:
 * the original when it plays that as it is, otherwise a version made for it.
 */
export async function planDownload(
  context: Context,
  itemId: string,
  choose: ChooseAudio,
  forTv = false,
): Promise<Plan> {
  const item = await fetchItem(context, itemId);
  const options = {
    startTicks: 0,
    directPlay: true,
    profile: forTv ? chromecastProfile() : undefined,
  };
  let playback = await requestPlayback(context, itemId, options);
  const wanted = choose(playback.source);
  if (wanted !== undefined && wanted !== playback.audioIndex) {
    playback = await requestPlayback(context, itemId, { ...options, audioIndex: wanted });
  }
  const original = playback.method === "DirectPlay";
  if (!original && !playback.hls) throw { kind: "unsupported", message: playback.method };
  return { item, playback, kind: original ? "original" : "converted", forTv: forTv && !original };
}

/**
 * Upper bound for a converted version, in bytes: the server's video and audio bitrates over the
 * duration, plus a little for the container. A copied video is about the size of the file.
 * `null` when the server did not say.
 */
export function estimateSize(plan: Plan): number | null {
  const { playback, item } = plan;
  if (playback.method === "DirectStream") return playback.source.Size ?? null;
  const params = new URLSearchParams(playback.path.slice(playback.path.indexOf("?") + 1));
  const bits = Number(params.get("VideoBitrate")) + Number(params.get("AudioBitrate") ?? 0);
  const seconds = (item.RunTimeTicks ?? 0) / 10_000_000;
  return bits > 0 && seconds > 0 ? Math.round(((bits * seconds) / 8) * 1.05) : null;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function folderTitle(item: BaseItemDto): string {
  if (item.Type === "Episode") {
    const code =
      item.ParentIndexNumber != null && item.IndexNumber != null
        ? `S${pad(item.ParentIndexNumber)}E${pad(item.IndexNumber)}`
        : "";
    return [item.SeriesName, code, item.Name].filter(Boolean).join(" ");
  }
  return item.ProductionYear ? `${item.Name} (${item.ProductionYear})` : (item.Name ?? "");
}

export async function toRequest(context: Context, plan: Plan): Promise<NewDownload> {
  const { item, playback, kind } = plan;
  const { source } = playback;
  return {
    itemId: item.Id!,
    mediaSourceId: source.Id ?? item.Id!,
    playSessionId: playback.playSessionId,
    kind,
    forTv: plan.forTv,
    // The Chromecast gets the video made again, not copied.
    path: plan.forTv ? remakingVideo(playback.path) : playback.path,
    container: source.Container ?? null,
    title: folderTitle(item),
    subtitles: playback.subtitles,
    meta: {
      name: item.Name ?? "",
      seriesName: item.SeriesName ?? undefined,
      season: item.ParentIndexNumber ?? undefined,
      episode: item.IndexNumber ?? undefined,
      year: item.ProductionYear ?? undefined,
      runtimeTicks: item.RunTimeTicks ?? source.RunTimeTicks ?? 0,
      audioIndex: playback.audioIndex,
      audioLabel: audioTracks(source).find((a) => a.index === playback.audioIndex)?.label,
      // Only what the player shows; the source also carries server paths.
      source: {
        Id: source.Id,
        Container: source.Container,
        Bitrate: source.Bitrate,
        MediaStreams: source.MediaStreams?.filter((s) => s.Type !== "Subtitle"),
      },
      segments: await fetchSegments(context, item),
    },
    positionTicks: item.UserData?.PlaybackPositionTicks ?? 0,
    played: item.UserData?.Played ?? false,
  };
}
