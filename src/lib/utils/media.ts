import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models/base-item-dto";

/** Labels such as 4K or HDR, derived from the video stream. */
export function qualityBadges(item: BaseItemDto): string[] {
  const video = item.MediaStreams?.find((s) => s.Type === "Video");
  if (!video) return [];
  const width = video.Width ?? 0;
  const height = video.Height ?? 0;
  const badges: string[] = [];
  // Width or height, because cropped films are shorter than the nominal size.
  if (width >= 3800 || height >= 2000) badges.push("4K");
  else if (width >= 1900 || height >= 1000) badges.push("1080p");
  if (video.VideoRangeType?.startsWith("DOVI")) badges.push("DV");
  else if (video.VideoRange === "HDR") badges.push("HDR");
  return badges;
}

const TICKS_PER_SECOND = 10_000_000;

/** Jellyfin durations are in 100 ns ticks. */
export function ticksToMinutes(ticks: number): number {
  return Math.round(ticks / TICKS_PER_SECOND / 60);
}

export function formatDuration(ticks: number): string {
  const total = Math.round(ticks / TICKS_PER_SECOND);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
}

/** Secondary line of a card. */
export function subtitleOf(item: BaseItemDto): string {
  switch (item.Type) {
    case "Episode": {
      const code =
        item.ParentIndexNumber != null && item.IndexNumber != null
          ? `S${item.ParentIndexNumber}:E${item.IndexNumber}`
          : "";
      return [code, item.Name].filter(Boolean).join(" · ");
    }
    case "MusicAlbum":
    case "Audio":
      return item.AlbumArtist ?? item.Artists?.join(", ") ?? "";
    case "Playlist":
      return item.ChildCount != null ? `${item.ChildCount}` : "";
    default:
      return item.ProductionYear ? String(item.ProductionYear) : "";
  }
}

export const titleOf = (item: BaseItemDto): string =>
  (item.Type === "Episode" ? item.SeriesName : item.Name) ?? "";
