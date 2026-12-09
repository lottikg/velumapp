import type { Download } from "./types";

export interface DownloadedAlbum {
  key: string;
  artist: string;
  album: string;
  /** In album order. */
  songs: Download[];
  bytes: number;
}

/** Downloaded songs grouped by artist and album. `songs` must already be in order. */
export function groupAlbums(songs: Download[]): DownloadedAlbum[] {
  const albums = new Map<string, DownloadedAlbum>();
  for (const song of songs) {
    const artist = song.music?.artist ?? "";
    const album = song.music?.album ?? "";
    const key = `${artist}\u0000${album}`;
    const group = albums.get(key) ?? { key, artist, album, songs: [], bytes: 0 };
    group.songs.push(song);
    group.bytes += song.bytesDone;
    albums.set(key, group);
  }
  return [...albums.values()];
}
