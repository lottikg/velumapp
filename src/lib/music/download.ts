/** Downloading songs to play without the server. */
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models/base-item-dto";
import { startDownload } from "@/lib/downloads/commands";
import type { Download, NewDownload, TrackMeta } from "@/lib/downloads/types";
import { posterRef } from "@/lib/jellyfin/images";
import type { Context } from "@/lib/jellyfin/items";
import { queueTrack, type QueueTrack } from "@/lib/store/musicStore";
import { audioFormat } from "./format";
import { requestTrack } from "./playback";

/** Size on disk of the original file, when the server says. */
export const sizeOf = (track: BaseItemDto): number => track.MediaSources?.[0]?.Size ?? 0;

export function trackMeta(track: BaseItemDto): TrackMeta {
  const queued = queueTrack(track);
  return {
    name: queued.name,
    artist: queued.artist,
    album: queued.album,
    albumId: queued.albumId,
    image: posterRef(track),
    duration: queued.duration,
    format: audioFormat(track),
    track: track.IndexNumber ?? null,
    disc: track.ParentIndexNumber ?? null,
  };
}

/** Songs are saved as they are; if the app could not play the file as it is, there is nothing to save. */
export async function downloadTrack(
  context: Context,
  serverId: string,
  track: BaseItemDto,
): Promise<Download> {
  const id = track.Id ?? "";
  const playback = await requestTrack(context, id);
  if (playback.hls) throw { kind: "unsupported", message: track.Name ?? "" };
  const meta = trackMeta(track);
  const request: NewDownload = {
    itemId: id,
    mediaSourceId: playback.mediaSourceId,
    playSessionId: playback.playSessionId,
    kind: "original",
    path: playback.path,
    container: playback.container,
    title: meta.name,
    subtitles: [],
    // The record keeps it as opaque data; the shape is `TrackMeta`.
    meta: meta as never,
    positionTicks: 0,
    played: false,
    music: {
      artist: track.AlbumArtist || meta.artist,
      album: meta.album,
      coverItemId: posterRef(track)?.itemId ?? null,
    },
  };
  return startDownload(serverId, context.userId, request);
}

/** A finished download, as a queue entry that plays from the disk. */
export function localTrack(download: Download): QueueTrack {
  const meta = download.meta as unknown as TrackMeta;
  return {
    id: download.itemId,
    name: meta.name,
    artist: meta.artist,
    album: meta.album,
    albumId: meta.albumId,
    image: meta.image,
    duration: meta.duration,
    format: meta.format,
    local: { downloadId: download.id, file: download.videoFile },
  };
}

