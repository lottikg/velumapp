import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { useJellyfin } from "@/hooks/useJellyfin";
import { useAuthStore } from "@/lib/store/authStore";
import { selectActiveServer, useServerStore } from "@/lib/store/serverStore";

import { openDownload } from "@/lib/downloads/commands";
import { closeStream, openStream } from "@/lib/jellyfin/playback";
import { requestTrack } from "@/lib/music/playback";
import { isActive, useCastStore } from "@/lib/store/castStore";
import { currentTrack, useMusicStore } from "@/lib/store/musicStore";
import { useUiStore } from "@/lib/store/uiStore";
import { toAppError } from "@/lib/utils/errors";
import { useMediaSession } from "./useMediaSession";
import { useMusicOnDevice } from "./useMusicOnDevice";
import { recordDownloadPlay } from "@/lib/downloads/commands";
import { syncProgress } from "@/lib/downloads/sync";
import { Listening } from "@/lib/music/plays";
import { useTrackReports } from "./useTrackReports";

/**
 * The audio element. Lives as long as the session, so music keeps playing
 * while browsing; the store says what it should be doing.
 */
export function MusicEngine() {
  // Without the server only downloaded songs play, so there may be no session.
  const api = useJellyfin();
  const userId = useAuthStore((s) => s.user?.id);
  const serverId = useServerStore((s) => selectActiveServer(s)?.id);
  const context = api && userId ? { api, userId } : null;
  const latest = useRef({ context, serverId });
  latest.current = { context, serverId };
  const audio = useRef<HTMLAudioElement>(null);
  // Songs heard from the disk are not reported live: they are counted and sent later.
  const listening = useRef<{ downloadId: string; counter: Listening } | null>(null);
  // The position of a song on the television, when that is where it plays.
  const castRead = useRef({ seconds: 0, paused: false });
  const reports = useTrackReports(() =>
    useCastStore.getState().device
      ? castRead.current
      : { seconds: audio.current?.currentTime ?? 0, paused: audio.current?.paused ?? true },
  );
  const track = useMusicStore(currentTrack);
  const load = useMusicStore((s) => s.load);
  const playing = useMusicStore((s) => s.playing);
  const seekTo = useMusicStore((s) => s.seekTo);
  const { volume, muted } = useUiStore();
  // Number of the source attached to the element, 0 while there is none. Never
  // repeats: React may merge "none" and the next one into a single render.
  const [ready, setReady] = useState(0);
  const attached = useRef(0);
  const { pathname } = useLocation();
  const casting = useCastStore((s) => !!s.device);
  const filmOnTv = useCastStore((s) => !!s.media && isActive(s.status));

  // A film takes over the speakers and the media keys, here or on the television.
  const watching = pathname.startsWith("/play");
  useEffect(() => {
    if (watching) useMusicStore.getState().pause();
  }, [watching]);
  useMediaSession(serverId ?? "", !watching && !filmOnTv);
  useMusicOnDevice(context, serverId ?? "", reports, castRead);

  // Signing out or switching accounts ends the music.
  useEffect(() => () => useMusicStore.getState().stop(), []);

  const id = track?.id;
  const key = track?.key;
  useEffect(() => {
    // On the television, the element stays silent.
    if (!id || casting) return;
    const element = audio.current!;
    let cancelled = false;
    let release: (() => void) | undefined;
    const fail = (error: unknown) => {
      if (!cancelled) useMusicStore.setState({ playing: false, error: toAppError(error) });
    };

    const local = track?.local;
    const duration = track?.duration ?? 0;
    void (async () => {
      if (local) {
        const session = await openDownload(local.downloadId);
        release = () => void closeStream(session.sessionId, null).catch(() => {});
        if (cancelled) return release();
        element.src = `${session.baseUrl}/${local.file}`;
        listening.current = { downloadId: local.downloadId, counter: new Listening(duration) };
        setReady(++attached.current);
        return;
      }
      const { context, serverId } = latest.current;
      if (!context || !serverId) throw { kind: "network", message: "" };
      const playback = await requestTrack(context, id);
      const stream = await openStream(serverId, context.userId);
      let destroy: (() => void) | undefined;
      release = () => {
        destroy?.();
        void closeStream(stream.sessionId, playback.hls ? playback.playSessionId : null).catch(
          () => {},
        );
      };
      if (cancelled) return release();
      const url = stream.baseUrl + playback.path;
      const Hls = playback.hls ? (await import("hls.js")).default : null;
      if (cancelled) return;
      if (Hls?.isSupported()) {
        const hls = new Hls();
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal) fail({ kind: "unplayable", message: data.details });
        });
        hls.loadSource(url);
        hls.attachMedia(element);
        destroy = () => hls.destroy();
      } else {
        element.src = url;
      }
      reports.load(context, {
        itemId: id,
        mediaSourceId: playback.mediaSourceId,
        playSessionId: playback.playSessionId,
        method: playback.hls ? "Transcode" : "DirectPlay",
      });
      setReady(++attached.current);
    })().catch(fail);

    return () => {
      cancelled = true;
      // While the element still knows the position.
      reports.unload();
      listening.current = null;
      element.pause();
      element.removeAttribute("src");
      element.load();
      release?.();
      setReady(0);
    };
  }, [key, id, load, casting]);

  useEffect(() => {
    const element = audio.current!;
    if (!ready) return;
    // Rejected when a newer load interrupts it, which is expected.
    if (playing) element.play().catch(() => {});
    else element.pause();
  }, [playing, ready]);

  useEffect(() => {
    if (seekTo === null || !ready) return;
    audio.current!.currentTime = seekTo;
    useMusicStore.setState({ seekTo: null });
  }, [seekTo, ready]);

  useEffect(() => {
    audio.current!.volume = volume;
    audio.current!.muted = muted;
  }, [volume, muted]);

  return (
    <audio
      ref={audio}
      // The stream comes from the local proxy's origin.
      crossOrigin="anonymous"
      onPlaying={reports.playing}
      onPause={reports.changed}
      onSeeked={reports.changed}
      onTimeUpdate={(event) => {
        reports.tick();
        const heard = listening.current;
        if (heard?.counter.tick(event.currentTarget.currentTime)) {
          void recordDownloadPlay(heard.downloadId, Date.now())
            // Told at once if the server is there; otherwise at the next start.
            .then(() => {
              const { context, serverId } = latest.current;
              if (context && serverId) return syncProgress(context, serverId);
            })
            .catch(() => {});
        }
        const { currentTime } = event.currentTarget;
        if (useMusicStore.getState().seekTo === null) {
          useMusicStore.setState({ position: currentTime });
        }
      }}
      onEnded={() => {
        reports.ended();
        useMusicStore.getState().ended();
      }}
      onError={(event) => {
        const { error, src } = event.currentTarget;
        // Removing the source also raises an error.
        if (!error || !src) return;
        useMusicStore.setState({
          playing: false,
          error: { kind: "unplayable", message: `${error.code}: ${error.message}` },
        });
      }}
    />
  );
}
