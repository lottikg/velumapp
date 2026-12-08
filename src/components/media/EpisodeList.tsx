import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { DownloadButton } from "@/components/download/DownloadButton";
import { Button } from "@/components/ui/button";
import { useQuery } from "@/hooks/useQuery";
import { fetchEpisodes, fetchSeasons, type BaseItemDto } from "@/lib/jellyfin/items";
import { ticksToMinutes } from "@/lib/utils/media";
import { MediaImage } from "./MediaImage";
import { QualityBadges } from "./QualityBadges";
import { Empty, QueryState } from "./States";

function Episodes({ seriesId, seasonId }: { seriesId: string; seasonId: string }) {
  const { t } = useTranslation();
  const query = useQuery(`episodes|${seasonId}`, (c) => fetchEpisodes(c, seriesId, seasonId));
  return (
    <QueryState query={query}>
      {(episodes) =>
        episodes.length === 0 ? (
          <Empty message={t("library.empty")} />
        ) : (
          <ul className="flex flex-col gap-2">
            <li className="self-end">
              <DownloadButton
                size="sm"
                label={t("downloads.season")}
                title={episodes[0].SeasonName ?? ""}
                // Episodes announced but not on the server have no file.
                itemIds={episodes.flatMap((e) =>
                  e.Id && e.LocationType !== "Virtual" ? [e.Id] : [],
                )}
              />
            </li>
            {episodes.map((episode) => (
              <li key={episode.Id}>
                <Link
                  to={`/item/${episode.Id}`}
                  className="flex gap-4 rounded-lg p-2 transition-colors hover:bg-accent"
                >
                  <MediaImage
                    image={
                      episode.Id && episode.ImageTags?.Primary
                        ? { itemId: episode.Id, type: "Primary", tag: episode.ImageTags.Primary }
                        : null
                    }
                    width={360}
                    className="aspect-video w-40 shrink-0 self-start rounded-md"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-medium">
                      <span className="truncate">
                        {episode.IndexNumber != null && `${episode.IndexNumber}. `}
                        {episode.Name}
                      </span>
                      <QualityBadges item={episode} />
                    </p>
                    {!!episode.RunTimeTicks && (
                      <p className="text-xs text-muted-foreground">
                        {t("detail.minutes", { value: ticksToMinutes(episode.RunTimeTicks) })}
                      </p>
                    )}
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                      {episode.Overview}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )
      }
    </QueryState>
  );
}

export function EpisodeList({
  seriesId,
  selected,
  onSelect,
}: {
  seriesId: string;
  selected: string | null;
  onSelect: (seasonId: string) => void;
}) {
  const { t } = useTranslation();
  const query = useQuery(`seasons|${seriesId}`, (c) => fetchSeasons(c, seriesId));
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t("detail.episodes")}</h2>
      <QueryState query={query}>
        {(seasons: BaseItemDto[]) => {
          const current = seasons.find((s) => s.Id === selected) ?? seasons[0];
          if (!current?.Id) return <Empty message={t("library.empty")} />;
          return (
            <>
              <div className="flex flex-wrap gap-2">
                {seasons.map((season) => (
                  <Button
                    key={season.Id}
                    size="sm"
                    variant={season.Id === current.Id ? "default" : "outline"}
                    aria-pressed={season.Id === current.Id}
                    onClick={() => onSelect(season.Id!)}
                  >
                    {season.Name}
                  </Button>
                ))}
              </div>
              <Episodes key={current.Id} seriesId={seriesId} seasonId={current.Id} />
            </>
          );
        }}
      </QueryState>
    </section>
  );
}
