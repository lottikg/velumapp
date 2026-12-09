import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models/base-item-dto";
import { Check, Download as DownloadIcon, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useDownloads } from "@/hooks/useDownloads";
import { useSession } from "@/hooks/useQuery";
import { formatBytes } from "@/lib/downloads/format";
import type { Download } from "@/lib/downloads/types";
import { downloadTrack, sizeOf } from "@/lib/music/download";
import { toAppError, type AppError } from "@/lib/utils/errors";

const NOTICE_MS = 3500;
const NOT_TRACKED = new Set<string>();

/** Ids of songs already downloaded or queued. */
function useDownloaded(): { have: Set<string>; done: Set<string> } {
  const downloads = useDownloads();
  const songs = downloads.filter((d: Download) => d.music);
  return {
    have: songs.length ? new Set(songs.map((d) => d.itemId)) : NOT_TRACKED,
    done: new Set(songs.filter((d) => d.status === "completed").map((d) => d.itemId)),
  };
}

/**
 * Downloading songs: one starts at once, several ask first, with the space
 * they will take. Render `dialog` once.
 */
export function useTrackDownload() {
  const { t, i18n } = useTranslation();
  const { context, serverId } = useSession();
  const { have } = useDownloaded();
  const [asking, setAsking] = useState<BaseItemDto[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const run = async (tracks: BaseItemDto[]) => {
    setBusy(true);
    setError(null);
    let queued = 0;
    let failure: AppError | null = null;
    // One at a time, to be gentle with the server.
    for (const track of tracks) {
      try {
        await downloadTrack(context, serverId, track);
        queued++;
      } catch (e) {
        failure ??= toAppError(e);
      }
    }
    setBusy(false);
    setAsking(null);
    if (failure) setError(failure);
    if (queued) setNotice(t("music.downloadQueued", { count: queued }));
  };

  /** Only what is not there yet. */
  const request = (tracks: BaseItemDto[]) => {
    const missing = tracks.filter((track) => track.Id && !have.has(track.Id));
    if (missing.length === 1) void run(missing);
    else if (missing.length > 1) setAsking(missing);
  };

  const bytes = asking?.reduce((sum, track) => sum + sizeOf(track), 0) ?? 0;
  return {
    have,
    request,
    busy,
    dialog: (
      <>
        {asking && (
          <Dialog open onOpenChange={(open) => !open && !busy && setAsking(null)}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{t("music.downloadTitle", { count: asking.length })}</DialogTitle>
                <DialogDescription>
                  {bytes > 0
                    ? t("music.downloadSize", { size: formatBytes(bytes, i18n.language) })
                    : t("music.downloadNoSize")}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" disabled={busy} onClick={() => setAsking(null)}>
                  {t("common.cancel")}
                </Button>
                <Button disabled={busy} onClick={() => void run(asking)}>
                  {busy ? <LoaderCircle className="animate-spin" /> : <DownloadIcon />}
                  {t("detail.download")}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
        {error && <ErrorAlert error={error} />}
        {notice && (
          <div
            role="status"
            className="fixed right-4 bottom-24 z-50 flex items-center gap-2 rounded-lg border bg-card px-4 py-3 text-sm shadow-lg"
          >
            <Check className="size-4 text-primary-hover" aria-hidden />
            {notice}
          </div>
        )}
      </>
    ),
  };
}

/** "Download" for a list of songs; links to the list once they are all there. */
export function TrackDownloadButton({
  tracks,
  onRequest,
  busy,
  have,
}: {
  tracks: BaseItemDto[];
  onRequest: () => void;
  busy: boolean;
  have: Set<string>;
}) {
  const { t } = useTranslation();
  const { done } = useDownloaded();
  const ids = tracks.flatMap((track) => (track.Id ? [track.Id] : []));
  const complete = ids.length > 0 && ids.every((id) => have.has(id));
  if (complete) {
    const finished = ids.every((id) => done.has(id));
    return (
      <Button asChild size="lg" variant="outline">
        <Link to="/downloads">
          {finished ? <Check /> : <DownloadIcon />}
          {t(finished ? "downloads.downloaded" : "downloads.inQueue")}
        </Link>
      </Button>
    );
  }
  return (
    <Button size="lg" variant="outline" disabled={busy || !ids.length} onClick={onRequest}>
      {busy ? <LoaderCircle className="animate-spin" /> : <DownloadIcon />}
      {t("detail.download")}
    </Button>
  );
}
