import { useEffect, useState } from "react";
import { posterUrl } from "@/lib/downloads/commands";
import { imageUrl, type ImageRef } from "@/lib/jellyfin/images";
import { currentTrack, useMusicStore } from "@/lib/store/musicStore";

const SKIP_SECONDS = 10;
const ARTWORK_WIDTH = 512;

/** The system cannot read the app's image protocol, so hand it a copy. */
function useArtwork(serverId: string, image: ImageRef | null, downloadId?: string) {
  const url = downloadId
    ? posterUrl(downloadId)
    : image && imageUrl(serverId, image.itemId, image.type, image.tag, ARTWORK_WIDTH);
  const [artwork, setArtwork] = useState<{ url: string; src: string; type: string } | null>(null);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    let src: string | undefined;
    fetch(url)
      .then((response) => (response.ok ? response.blob() : Promise.reject(response.status)))
      .then((blob) => {
        if (cancelled) return;
        src = URL.createObjectURL(blob);
        setArtwork({ url, src, type: blob.type });
      })
      // Without a cover the system shows its own placeholder.
      .catch(() => {});
    return () => {
      cancelled = true;
      if (src) URL.revokeObjectURL(src);
    };
  }, [url]);

  return artwork && artwork.url === url ? artwork : null;
}

/**
 * Media keys and the system's media controls. Released while `active` is false,
 * so that they act on the video being watched instead.
 */
export function useMediaSession(serverId: string, active: boolean) {
  const track = useMusicStore(currentTrack);
  const playing = useMusicStore((s) => s.playing);
  const position = useMusicStore((s) => s.position);
  const artwork = useArtwork(serverId, track?.image ?? null, track?.local?.downloadId);
  const enabled = active && !!track;

  useEffect(() => {
    const session = navigator.mediaSession;
    if (!session || !enabled) return;
    const music = () => useMusicStore.getState();
    const seekBy = (seconds: number) => music().seek(Math.max(0, music().position + seconds));
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => useMusicStore.setState({ playing: true })],
      ["pause", () => music().pause()],
      ["stop", () => music().pause()],
      ["previoustrack", () => music().previous()],
      ["nexttrack", () => music().next()],
      ["seekbackward", (d) => seekBy(-(d.seekOffset ?? SKIP_SECONDS))],
      ["seekforward", (d) => seekBy(d.seekOffset ?? SKIP_SECONDS)],
      ["seekto", (d) => d.seekTime !== undefined && music().seek(d.seekTime)],
    ];
    const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // An action this system does not know.
      }
    };
    handlers.forEach(([action, handler]) => set(action, handler));
    return () => {
      handlers.forEach(([action]) => set(action, null));
      session.metadata = null;
      session.playbackState = "none";
    };
  }, [enabled]);

  useEffect(() => {
    if (!navigator.mediaSession || !enabled) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.name,
      artist: track.artist,
      album: track.album,
      artwork: artwork ? [{ src: artwork.src, type: artwork.type }] : [],
    });
  }, [enabled, track?.key, artwork]);

  useEffect(() => {
    const session = navigator.mediaSession;
    if (!session || !enabled) return;
    session.playbackState = playing ? "playing" : "paused";
    if (track.duration > 0) {
      session.setPositionState({
        duration: track.duration,
        position: Math.min(Math.max(0, position), track.duration),
        playbackRate: 1,
      });
    }
  }, [enabled, playing, position, track?.key]);
}
