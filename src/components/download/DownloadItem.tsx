import { Clapperboard, Pause, Play, RotateCw, Trash2, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { deleteDownload, pauseDownload, posterUrl, resumeDownload } from "@/lib/downloads/commands";
import { downloadTitle, formatBytes, progressOf } from "@/lib/downloads/format";
import type { Download } from "@/lib/downloads/types";
import { toAppError, type AppError } from "@/lib/utils/errors";

export function DownloadItem({ download }: { download: Download }) {
  const { t, i18n } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const [failure, setFailure] = useState<AppError | null>(null);
  // The poster arrives with the download, so a miss is retried when it advances.
  const [missedAt, setMissedAt] = useState<string | null>(null);
  const { status, meta } = download;
  const completed = status === "completed";
  const progress = progressOf(download);
  const title = downloadTitle(meta);
  const error = failure ?? download.error;
  const run = (action: Promise<unknown>) => {
    setFailure(null);
    action.catch((e) => setFailure(toAppError(e)));
  };

  const details = [
    t(`downloads.kind.${download.kind}`),
    meta.audioLabel,
    download.played && t("downloads.watched"),
    completed
      ? formatBytes(download.bytesDone, i18n.language)
      : [
          t(`downloads.status.${status}`),
          progress !== null && `${Math.floor(progress * 100)}%`,
          download.bytesDone > 0 && formatBytes(download.bytesDone, i18n.language),
        ]
          .filter(Boolean)
          .join(" "),
  ].filter(Boolean);

  return (
    <li className="flex items-center gap-4 rounded-lg border bg-card p-3" aria-label={title}>
      <div className="flex h-20 w-14 shrink-0 items-center justify-center overflow-hidden rounded bg-accent">
        {missedAt === status ? (
          <Clapperboard className="size-6 text-muted-foreground" aria-hidden />
        ) : (
          <img
            src={posterUrl(download.id)}
            alt=""
            className="size-full object-cover"
            onError={() => setMissedAt(status)}
          />
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="truncate font-medium">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{details.join(" · ")}</p>
        {!completed && (
          <div
            role="progressbar"
            aria-label={title}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress === null ? undefined : Math.floor(progress * 100)}
            className="h-1.5 overflow-hidden rounded-full bg-accent"
          >
            <div
              className="h-full bg-primary transition-[width] duration-200"
              style={{ width: `${(progress ?? 0) * 100}%` }}
            />
          </div>
        )}
        {error && (
          <p role="alert" className="text-xs text-destructive" title={error.message}>
            {t(`errors.${error.kind}`)}
          </p>
        )}
      </div>

      {completed && (
        <Button asChild>
          <Link to={`/play-offline/${download.id}`}>
            <Play />
            {t("detail.play")}
          </Link>
        </Button>
      )}
      {(status === "queued" || status === "downloading") && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("downloads.pause")}
          title={t("downloads.pause")}
          onClick={() => run(pauseDownload(download.id))}
        >
          <Pause />
        </Button>
      )}
      {(status === "paused" || status === "failed") && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t(status === "paused" ? "downloads.resume" : "common.retry")}
          title={t(status === "paused" ? "downloads.resume" : "common.retry")}
          onClick={() => run(resumeDownload(download.id))}
        >
          {status === "paused" ? <Play /> : <RotateCw />}
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label={t(completed ? "downloads.delete" : "downloads.cancel")}
        title={t(completed ? "downloads.delete" : "downloads.cancel")}
        onClick={() => setConfirming(true)}
      >
        {completed ? <Trash2 /> : <X />}
      </Button>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t(completed ? "downloads.deleteTitle" : "downloads.cancelTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("downloads.deleteHint", { title })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.back")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => run(deleteDownload(download.id))}>
              {t(completed ? "downloads.delete" : "downloads.cancel")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}
