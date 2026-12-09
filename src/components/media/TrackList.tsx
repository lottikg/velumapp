import {
  ArrowDown,
  ArrowUp,
  Download,
  EllipsisVertical,
  ListEnd,
  ListMusic,
  ListStart,
  Play,
  Shuffle,
  Trash2,
  Volume2,
} from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FormatBadge } from "@/components/music/FormatBadge";
import { useMusicActions } from "@/components/music/useMusicActions";
import { usePlaylistPicker } from "@/components/music/usePlaylistPicker";
import { TrackDownloadButton, useTrackDownload } from "@/components/music/useTrackDownload";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ErrorAlert } from "@/components/ErrorAlert";
import { useQuery, useSession } from "@/hooks/useQuery";
import { fetchPlaylistTracks, fetchTracks, type BaseItemDto } from "@/lib/jellyfin/items";
import { moveInPlaylist, removeFromPlaylist } from "@/lib/jellyfin/playlists";
import { toAppError, type AppError } from "@/lib/utils/errors";
import { audioFormat } from "@/lib/music/format";
import { arrange } from "@/lib/music/sections";
import { currentTrack, queueTrack, useMusicStore } from "@/lib/store/musicStore";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/utils/media";
import { Empty, QueryState } from "./States";

function Tracks({ list, playlistId }: { list: BaseItemDto[]; playlistId?: string }) {
  const { t } = useTranslation();
  // A playlist keeps the user's order; an album is split into its parts.
  const { items: tracks, headings } = useMemo(
    () => (playlistId ? { items: list, headings: list.map(() => null) } : arrange(list)),
    [list, playlistId],
  );
  const { context } = useSession();
  const picker = usePlaylistPicker();
  const download = useTrackDownload();
  const [failure, setFailure] = useState<AppError | null>(null);
  const numbered = !!playlistId;
  /** Edits the playlist; the list reloads by itself once the server answers. */
  const edit = (change: () => Promise<void>) => {
    setFailure(null);
    change().catch((error) => setFailure(toAppError(error)));
  };
  const current = useMusicStore((s) => currentTrack(s)?.id);
  const music = useMusicActions();
  const all = () => tracks.map(queueTrack);

  return (
    <>
      <div className="flex gap-2">
        <Button size="lg" onClick={() => music.playAll(all())}>
          <Play />
          {t("detail.play")}
        </Button>
        <Button size="lg" variant="outline" onClick={() => music.shuffleAll(all())}>
          <Shuffle />
          {t("music.shuffle")}
        </Button>
        <Button size="lg" variant="outline" onClick={() => music.enqueue(all())}>
          <ListEnd />
          {t("music.enqueue")}
        </Button>
        <Button
          size="lg"
          variant="outline"
          onClick={() => picker.open(tracks.flatMap((track) => (track.Id ? [track.Id] : [])))}
        >
          <ListMusic />
          {t("playlists.addTo")}
        </Button>
        <TrackDownloadButton
          tracks={tracks}
          busy={download.busy}
          have={download.have}
          onRequest={() => download.request(tracks)}
        />
      </div>
      <ol className="flex flex-col divide-y">
        {tracks.map((track, index) => {
          const format = audioFormat(track);
          const active = track.Id === current;
          const options = t("music.options", { name: track.Name ?? "" });
          const heading = headings[index];
          return (
            <Fragment key={`${track.Id}-${index}`}>
              {heading && (
                <li
                  role="presentation"
                  className="pt-4 pb-1 pl-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase first:pt-0"
                >
                  {[heading.album, heading.disc !== null && t("detail.disc", { number: heading.disc })]
                    .filter(Boolean)
                    .join(" · ")}
                </li>
              )}
              <li className="flex items-center gap-1">
              <button
                type="button"
                aria-current={active || undefined}
                onClick={() => music.playFrom(all(), index)}
                className="flex min-w-0 flex-1 items-center gap-4 rounded px-2 py-2 text-left text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="flex w-8 justify-end text-muted-foreground tabular-nums">
                  {active ? (
                    <Volume2 className="size-4 text-primary-hover" aria-hidden />
                  ) : (
                    numbered ? index + 1 : track.IndexNumber
                  )}
                </span>
                <span className={cn("min-w-0 flex-1 truncate", active && "text-primary-hover")}>
                  {track.Name}
                </span>
                <span className="max-w-1/4 truncate text-muted-foreground">
                  {track.Artists?.join(", ")}
                </span>
                <span className="flex w-48 shrink-0 items-center gap-2 text-xs text-muted-foreground">
                  {format && (
                    <>
                      <FormatBadge format={format} />
                      <span className="truncate tabular-nums">{format.detail}</span>
                    </>
                  )}
                </span>
                <span className="w-14 text-right text-muted-foreground tabular-nums">
                  {!!track.RunTimeTicks && formatDuration(track.RunTimeTicks)}
                </span>
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label={options} title={options}>
                    <EllipsisVertical />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-48">
                  <DropdownMenuItem onSelect={() => music.playNext([queueTrack(track)])}>
                    <ListStart />
                    {t("music.playNext")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => music.enqueue([queueTrack(track)])}>
                    <ListEnd />
                    {t("music.enqueue")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={!track.Id || download.have.has(track.Id)}
                    onSelect={() => download.request([track])}
                  >
                    <Download />
                    {t("detail.download")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => track.Id && picker.open([track.Id])}>
                    <ListMusic />
                    {t("playlists.addTo")}
                  </DropdownMenuItem>
                  {playlistId && track.PlaylistItemId && (
                    <>
                      <DropdownMenuItem
                        disabled={index === 0}
                        onSelect={() =>
                          edit(() => moveInPlaylist(context, playlistId, track.PlaylistItemId!, index - 1))
                        }
                      >
                        <ArrowUp />
                        {t("playlists.moveUp")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={index === tracks.length - 1}
                        onSelect={() =>
                          edit(() => moveInPlaylist(context, playlistId, track.PlaylistItemId!, index + 1))
                        }
                      >
                        <ArrowDown />
                        {t("playlists.moveDown")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() =>
                          edit(() => removeFromPlaylist(context, playlistId, [track.PlaylistItemId!]))
                        }
                      >
                        <Trash2 />
                        {t("playlists.remove")}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
              </li>
            </Fragment>
          );
        })}
      </ol>
      {failure && <ErrorAlert error={failure} />}
      {music.dialog}
      {picker.dialog}
      {download.dialog}
    </>
  );
}

/** The tracks of an album, or of a playlist in its own order. */
export function TrackList({ albumId, playlist = false }: { albumId: string; playlist?: boolean }) {
  const { t } = useTranslation();
  const query = useQuery(`tracks|${albumId}`, (c) =>
    playlist ? fetchPlaylistTracks(c, albumId) : fetchTracks(c, albumId),
  );
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t("detail.tracks")}</h2>
      <QueryState query={query}>
        {(tracks) =>
          tracks.length === 0 ? (
            <Empty message={t(playlist ? "playlists.emptyPlaylist" : "library.empty")} />
          ) : (
            <Tracks list={tracks} playlistId={playlist ? albumId : undefined} />
          )
        }
      </QueryState>
    </section>
  );
}
