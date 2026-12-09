import type { Download, DownloadMeta, TrackMeta } from "./types";

/** 0–1, or `null` while the size is unknown. */
export function progressOf(download: Download): number | null {
  if (download.status === "completed") return 1;
  if (download.kind === "converted") {
    return download.partsTotal ? download.partsDone / download.partsTotal : null;
  }
  return download.bytesTotal ? download.bytesDone / download.bytesTotal : null;
}

export function formatBytes(bytes: number, locale: string): string {
  const units = ["byte", "kilobyte", "megabyte", "gigabyte"] as const;
  const exponent = Math.min(units.length - 1, Math.floor(Math.log10(Math.max(1, bytes)) / 3));
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: units[exponent],
    maximumFractionDigits: exponent === 3 ? 1 : 0,
  }).format(bytes / 1000 ** exponent);
}

const pad = (n: number) => String(n).padStart(2, "0");

export function downloadTitle(meta: DownloadMeta): string {
  if (!meta.seriesName) return meta.year ? `${meta.name} (${meta.year})` : meta.name;
  const code =
    meta.season != null && meta.episode != null ? `S${pad(meta.season)}E${pad(meta.episode)}` : "";
  return [meta.seriesName, code, meta.name].filter(Boolean).join(" · ");
}

/** Movies first by name, then each series in episode order. */
export const compareDownloads = (a: DownloadMeta, b: DownloadMeta) =>
  (a.seriesName ?? "").localeCompare(b.seriesName ?? "") ||
  (a.season ?? 0) - (b.season ?? 0) ||
  (a.episode ?? 0) - (b.episode ?? 0) ||
  a.name.localeCompare(b.name);

/** Songs by artist, album, disc and number. */
export const compareSongs = (a: Download, b: Download) => {
  const [x, y] = [a.meta as unknown as TrackMeta, b.meta as unknown as TrackMeta];
  return (
    (a.music?.artist ?? "").localeCompare(b.music?.artist ?? "") ||
    (a.music?.album ?? "").localeCompare(b.music?.album ?? "") ||
    (x.disc ?? 0) - (y.disc ?? 0) ||
    (x.track ?? 0) - (y.track ?? 0) ||
    x.name.localeCompare(y.name)
  );
};
