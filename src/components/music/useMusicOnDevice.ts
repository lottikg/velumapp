import { useEffect, useRef, type MutableRefObject } from "react";
import { castCommand } from "@/lib/cast/commands";
import type { Context } from "@/lib/jellyfin/items";
import { useCastStore } from "@/lib/store/castStore";
import { currentTrack, useMusicStore } from "@/lib/store/musicStore";
import type { useTrackReports } from "./useTrackReports";

const TICK_MS = 250;
const send = (command: Parameters<typeof castCommand>[0]) => void castCommand(command).catch(() => {});

type Reports = ReturnType<typeof useTrackReports>;

/**
 * Plays the queue on the television while one is connected. The store keeps
 * saying what the user wants; this sends it there and brings back what the
 * television reports: position, pauses made from elsewhere, and the end of
 * each song.
 */
export function useMusicOnDevice(
  context: Context | null,
  serverId: string,
  reports: Reports,
  /** Where the report reads the position of a song on the television. */
  castRead: MutableRefObject<{ seconds: number; paused: boolean }>,
) {
  const device = useCastStore((s) => s.device);
  const cast = useCastStore((s) => s.track);
  const status = useCastStore((s) => s.status);
  const receivedAt = useCastStore((s) => s.receivedAt);
  const entry = useMusicStore(currentTrack);
  const load = useMusicStore((s) => s.load);
  const playing = useMusicStore((s) => s.playing);
  const seekTo = useMusicStore((s) => s.seekTo);
  const latest = useRef({ context, serverId, reports });
  latest.current = { context, serverId, reports };
  /** Which song, on which device, was last sent. */
  const sent = useRef<string | null>(null);
  const previous = useRef<string | null>(null);
  /** Songs the television could not read as they are, already tried converted. */
  const converted = useRef(new Set<string>());

  const mine = !!device && !!cast && status?.loadId === cast.loadId;

  // Sends the song when it is wanted: it starts, or it was chosen while paused.
  useEffect(() => {
    if (!device || !entry || !playing) return;
    const signature = `${device.id}|${entry.key}|${load}`;
    if (sent.current === signature) return;
    sent.current = signature;
    const { context, serverId, reports } = latest.current;
    if (!context) return;
    // The previous song ends here, with the position it had.
    reports.unload();
    const store = useMusicStore.getState();
    void useCastStore
      .getState()
      .playTrack(context, serverId, entry, store.position)
      .then(({ target, error }) => {
        if (sent.current !== signature) return;
        if (error) {
          sent.current = null;
          return useMusicStore.setState({ playing: false, error });
        }
        reports.load(context, target);
      });
  }, [device?.id, entry?.key, load, playing]);

  // Whatever replaced the song on the device (a film, a disconnect) makes the
  // next play send it again.
  useEffect(() => {
    if (!cast) sent.current = null;
  }, [cast]);

  // What the television reports.
  useEffect(() => {
    if (!mine) return;
    const store = useMusicStore.getState();
    castRead.current = { seconds: status.currentTime, paused: status.state === "paused" };
    if (store.seekTo === null && status.state !== "finished") {
      useMusicStore.setState({ position: status.currentTime });
    }
    const was = previous.current;
    previous.current = status.state;
    const { reports } = latest.current;
    if (status.state === was) return reports.tick();

    switch (status.state) {
      case "playing":
        reports.playing();
        // Resumed from somewhere else.
        if (was === "paused" && !store.playing) useMusicStore.setState({ playing: true });
        break;
      case "paused":
        reports.changed();
        if (store.playing) useMusicStore.setState({ playing: false });
        break;
      case "finished":
        castRead.current = { seconds: status.duration ?? status.currentTime, paused: false };
        reports.ended();
        sent.current = null;
        store.ended();
        break;
      case "ended":
        reports.ended();
        sent.current = null;
        store.pause();
        break;
      case "failed": {
        reports.ended();
        // Some files the television cannot read as they are: the server converts them.
        const { context: ctx, serverId: server } = latest.current;
        if (cast?.target.method === "DirectPlay" && entry && ctx && !converted.current.has(entry.key)) {
          converted.current.add(entry.key);
          const signature = `${device?.id}|${entry.key}|${load}`;
          sent.current = signature;
          void useCastStore
            .getState()
            .playTrack(ctx, server, entry, store.position, true)
            .then(({ target, error }) => {
              if (sent.current !== signature) return;
              if (error) {
                sent.current = null;
                return useMusicStore.setState({ playing: false, error });
              }
              latest.current.reports.load(ctx, target);
            });
          break;
        }
        sent.current = null;
        useMusicStore.setState({
          playing: false,
          error: { kind: "castDevice", message: status.detail ?? "" },
        });
        break;
      }
    }
  }, [status]);

  // The user pressing play or pause.
  useEffect(() => {
    if (!mine) return;
    if (playing && status.state === "paused") send({ type: "play" });
    if (!playing && (status.state === "playing" || status.state === "buffering")) {
      send({ type: "pause" });
    }
  }, [playing]);

  useEffect(() => {
    if (!device || seekTo === null) return;
    if (mine && status.state !== "ended") {
      send({ type: "seek", position: seekTo });
      castRead.current.seconds = seekTo;
      latest.current.reports.changed();
    }
    // Not on the device yet: the position is sent along with the song.
    useMusicStore.setState({ seekTo: null });
  }, [seekTo]);

  // Moves the position between the television's updates.
  useEffect(() => {
    if (!mine || status.state !== "playing") return;
    const timer = setInterval(() => {
      const elapsed = (Date.now() - receivedAt) / 1000;
      const position = Math.min(status.currentTime + elapsed, status.duration ?? Infinity);
      castRead.current.seconds = position;
      if (useMusicStore.getState().seekTo === null) useMusicStore.setState({ position });
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [status, receivedAt, mine]);

  // Disconnecting hands the song back to this computer, where it was.
  useEffect(() => {
    const had = previous.current !== null || sent.current !== null;
    if (!device && had) {
      previous.current = null;
      latest.current.reports.unload();
      const store = useMusicStore.getState();
      if (store.queue.length) store.seek(store.position);
    }
  }, [device]);
}
