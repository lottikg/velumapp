import { Play, Volume2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FormatBadge } from "@/components/music/FormatBadge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useQuery } from "@/hooks/useQuery";
import { fetchTracks, type BaseItemDto } from "@/lib/jellyfin/items";
import { audioFormat } from "@/lib/music/format";
import { useCastStore } from "@/lib/store/castStore";
import { currentTrack, queueTrack, useMusicStore } from "@/lib/store/musicStore";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/utils/media";
import { Empty, QueryState } from "./States";

function Tracks({ tracks }: { tracks: BaseItemDto[] }) {
  const { t } = useTranslation();
  const current = useMusicStore((s) => currentTrack(s)?.id);
  const device = useCastStore((s) => s.device);
  /** Track waiting for the television to be disconnected. */
  const [blocked, setBlocked] = useState<number | null>(null);

  const playNow = (index: number) =>
    useMusicStore.getState().play(tracks.map(queueTrack), index);
  const play = (index: number) => (device ? setBlocked(index) : playNow(index));

  return (
    <>
      <Button size="lg" className="self-start" onClick={() => play(0)}>
        <Play />
        {t("detail.play")}
      </Button>
      <ol className="flex flex-col divide-y">
        {tracks.map((track, index) => {
          const format = audioFormat(track);
          const active = track.Id === current;
          return (
            <li key={track.Id}>
              <button
                type="button"
                aria-current={active || undefined}
                onClick={() => play(index)}
                className="flex w-full items-center gap-4 rounded px-2 py-2 text-left text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="flex w-8 justify-end text-muted-foreground tabular-nums">
                  {active ? (
                    <Volume2 className="size-4 text-primary-hover" aria-hidden />
                  ) : (
                    track.IndexNumber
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
            </li>
          );
        })}
      </ol>
      <Dialog open={blocked !== null} onOpenChange={(open) => !open && setBlocked(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("music.castTitle")}</DialogTitle>
            <DialogDescription>
              {t("music.castBlocked", { name: device?.name ?? "" })}
            </DialogDescription>
          </DialogHeader>
          <Button
            onClick={() => {
              useCastStore.getState().disconnect();
              if (blocked !== null) playNow(blocked);
              setBlocked(null);
            }}
          >
            {t("cast.watchHere")}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function TrackList({ albumId }: { albumId: string }) {
  const { t } = useTranslation();
  const query = useQuery(`tracks|${albumId}`, (c) => fetchTracks(c, albumId));
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t("detail.tracks")}</h2>
      <QueryState query={query}>
        {(tracks) =>
          tracks.length === 0 ? <Empty message={t("library.empty")} /> : <Tracks tracks={tracks} />
        }
      </QueryState>
    </section>
  );
}
