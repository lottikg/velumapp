import { Disc3, Play, Shuffle, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorAlert } from "@/components/ErrorAlert";
import { useMusicActions } from "@/components/music/useMusicActions";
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
import type { DownloadedAlbum } from "@/lib/downloads/albums";
import { deleteDownload, posterUrl } from "@/lib/downloads/commands";
import { formatBytes } from "@/lib/downloads/format";
import { localTrack } from "@/lib/music/download";
import { toAppError, type AppError } from "@/lib/utils/errors";
import { DownloadItem } from "./DownloadItem";

function AlbumCover({ downloadId }: { downloadId: string }) {
  const [missed, setMissed] = useState(false);
  return (
    <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded bg-accent">
      {missed ? (
        <Disc3 className="size-6 text-muted-foreground" aria-hidden />
      ) : (
        <img
          src={posterUrl(downloadId)}
          alt=""
          className="size-full object-cover"
          onError={() => setMissed(true)}
        />
      )}
    </div>
  );
}

function Album({ album }: { album: DownloadedAlbum }) {
  const { t, i18n } = useTranslation();
  const music = useMusicActions();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<AppError | null>(null);
  const tracks = () => album.songs.map(localTrack);
  const name = album.album || t("music.unknownAlbum");

  const remove = async () => {
    setBusy(true);
    setFailure(null);
    try {
      for (const song of album.songs) await deleteDownload(song.id);
      setConfirming(false);
    } catch (e) {
      setFailure(toAppError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <AlbumCover downloadId={album.songs[0].id} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-medium">{name}</h3>
          <p className="truncate text-xs text-muted-foreground">
            {[
              album.artist,
              t("music.songCount", { count: album.songs.length }),
              formatBytes(album.bytes, i18n.language),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => music.playAll(tracks())}>
          <Play />
          {t("detail.play")}
        </Button>
        <Button variant="outline" size="sm" onClick={() => music.shuffleAll(tracks())}>
          <Shuffle />
          {t("music.shuffle")}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("music.deleteAlbum", { name })}
          title={t("music.deleteAlbum", { name })}
          onClick={() => setConfirming(true)}
        >
          <Trash2 />
        </Button>
      </div>
      <ul className="flex flex-col gap-2 pl-4">
        {album.songs.map((song, index) => (
          <DownloadItem
            key={song.id}
            download={song}
            onPlay={() => music.playFrom(tracks(), index)}
          />
        ))}
      </ul>
      {music.dialog}
      <AlertDialog open={confirming} onOpenChange={(open) => !busy && setConfirming(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("music.deleteAlbumTitle", { name })}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("music.deleteAlbumHint", {
                count: album.songs.length,
                size: formatBytes(album.bytes, i18n.language),
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {failure && <ErrorAlert error={failure} />}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t("common.back")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(event) => {
                // Stays open until the files are gone.
                event.preventDefault();
                void remove();
              }}
            >
              {t("downloads.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

/** Downloaded songs, an album at a time, with the space they take. */
export function SongAlbums({ albums }: { albums: DownloadedAlbum[] }) {
  const { t, i18n } = useTranslation();
  if (!albums.length) return null;
  const total = albums.reduce((sum, album) => sum + album.bytes, 0);
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">
        {t("music.offlineTitle")}{" "}
        <span className="text-sm font-normal text-muted-foreground">
          {formatBytes(total, i18n.language)}
        </span>
      </h2>
      <ul className="flex flex-col gap-6">
        {albums.map((album) => (
          <Album key={album.key} album={album} />
        ))}
      </ul>
    </section>
  );
}
