import { EllipsisVertical, ListEnd, ListStart, Play, Shuffle, Volume2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FormatBadge } from "@/components/music/FormatBadge";
import { useMusicActions } from "@/components/music/useMusicActions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useQuery } from "@/hooks/useQuery";
import { fetchPlaylistTracks, fetchTracks, type BaseItemDto } from "@/lib/jellyfin/items";
import { audioFormat } from "@/lib/music/format";
import { currentTrack, queueTrack, useMusicStore } from "@/lib/store/musicStore";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/utils/media";
import { Empty, QueryState } from "./States";

function Tracks({ tracks, numbered }: { tracks: BaseItemDto[]; numbered: boolean }) {
  const { t } = useTranslation();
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
      </div>
      <ol className="flex flex-col divide-y">
        {tracks.map((track, index) => {
          const format = audioFormat(track);
          const active = track.Id === current;
          const options = t("music.options", { name: track.Name ?? "" });
          return (
            <li key={`${track.Id}-${index}`} className="flex items-center gap-1">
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
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          );
        })}
      </ol>
      {music.dialog}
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
          tracks.length === 0 ? <Empty message={t("library.empty")} /> : <Tracks tracks={tracks} numbered={playlist} />
        }
      </QueryState>
    </section>
  );
}
