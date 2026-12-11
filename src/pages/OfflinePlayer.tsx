import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router";
import { PlayerScreen } from "@/components/player/PlayerScreen";
import { castProblem } from "@/lib/cast/download";
import { useAccount } from "@/hooks/useDownloads";
import type { ActivePlayback } from "@/hooks/usePlayer";
import { listDownloads, openDownload } from "@/lib/downloads/commands";
import { downloadTitle } from "@/lib/downloads/format";
import { createLocalReporter, pendingSaves } from "@/lib/downloads/progress";
import type { Download } from "@/lib/downloads/types";
import { closeStream } from "@/lib/jellyfin/playback";
import { useAuthStore } from "@/lib/store/authStore";
import { toAppError, type AppError } from "@/lib/utils/errors";

function toPlayback(download: Download, baseUrl: string): ActivePlayback {
  return {
    baseUrl,
    method: "DirectPlay",
    path: `/${download.videoFile}`,
    hls: download.kind === "converted",
    playSessionId: null,
    subtitles: download.subtitles.map((s) => ({ ...s, path: `/${s.file}` })),
    source: download.meta.source,
    reasons: [],
    audioIndex: download.meta.audioIndex,
  };
}

/** Plays a downloaded file. Needs neither the server nor a session. */
export default function OfflinePlayer() {
  const { id = "" } = useParams();
  const account = useAccount();
  const { serverId, userId } = account ?? {};
  const [loaded, setLoaded] = useState<{ download: Download; playback: ActivePlayback } | null>(
    null,
  );
  const [error, setError] = useState<AppError | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let release: (() => void) | undefined;
    setLoaded(null);
    setError(null);
    void (async () => {
      try {
        await pendingSaves();
        const list = serverId && userId ? await listDownloads(serverId, userId) : [];
        const download = list.find((d) => d.id === id);
        if (!download) throw { kind: "notFound", message: id };
        const stream = await openDownload(id);
        release = () => void closeStream(stream.sessionId, null).catch(() => {});
        if (cancelled) release();
        else setLoaded({ download, playback: toPlayback(download, stream.baseUrl) });
      } catch (e) {
        if (!cancelled) setError(toAppError(e));
      }
    })();
    return () => {
      cancelled = true;
      release?.();
    };
  }, [id, serverId, userId, attempt]);

  const download = loaded?.download;
  // Casting needs the session, even if what is cast comes from the disk.
  const signedIn = useAuthStore((s) => s.status === "signedIn");
  const report = useCallback(
    () => createLocalReporter(id, download?.meta.runtimeTicks ?? 0, download?.played ?? false),
    [id, download],
  );

  return (
    <PlayerScreen
      title={download ? downloadTitle(download.meta) : ""}
      playback={loaded?.playback ?? null}
      startTicks={download?.positionTicks ?? 0}
      error={error}
      onRetry={() => setAttempt((n) => n + 1)}
      segments={download?.meta.segments ?? []}
      castDownloadId={signedIn && download && !castProblem(download) ? id : undefined}
      createReporter={report}
      onUnplayable={(detail) => setError({ kind: "unplayable", message: detail })}
    />
  );
}
