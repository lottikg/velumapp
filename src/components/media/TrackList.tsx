import { useTranslation } from "react-i18next";
import { useQuery } from "@/hooks/useQuery";
import { fetchTracks } from "@/lib/jellyfin/items";
import { formatDuration } from "@/lib/utils/media";
import { Empty, QueryState } from "./States";

/** Listing only: playback arrives with the player. */
export function TrackList({ albumId }: { albumId: string }) {
  const { t } = useTranslation();
  const query = useQuery(`tracks|${albumId}`, (c) => fetchTracks(c, albumId));
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t("detail.tracks")}</h2>
      <QueryState query={query}>
        {(tracks) =>
          tracks.length === 0 ? (
            <Empty message={t("library.empty")} />
          ) : (
            <ol className="flex flex-col divide-y">
              {tracks.map((track) => (
                <li key={track.Id} className="flex items-center gap-4 px-2 py-2 text-sm">
                  <span className="w-8 text-right text-muted-foreground tabular-nums">
                    {track.IndexNumber}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{track.Name}</span>
                  <span className="truncate text-muted-foreground">{track.Artists?.join(", ")}</span>
                  <span className="w-14 text-right text-muted-foreground tabular-nums">
                    {!!track.RunTimeTicks && formatDuration(track.RunTimeTicks)}
                  </span>
                </li>
              ))}
            </ol>
          )
        }
      </QueryState>
    </section>
  );
}
