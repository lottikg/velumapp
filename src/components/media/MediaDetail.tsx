import { Cast as CastIcon, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router";
import { CastButton } from "@/components/cast/CastButton";
import { DownloadButton } from "@/components/download/DownloadButton";
import { Button } from "@/components/ui/button";
import { ArtistPlay } from "@/components/music/ArtistPlay";
import { PlaylistActions } from "@/components/music/PlaylistActions";
import { useQuery } from "@/hooks/useQuery";
import { useCastStore } from "@/lib/store/castStore";
import { backdropRef, posterRef } from "@/lib/jellyfin/images";
import { fetchArtistAlbums, type BaseItemDto } from "@/lib/jellyfin/items";
import { cn } from "@/lib/utils";
import { ticksToMinutes } from "@/lib/utils/media";
import { EpisodeList } from "./EpisodeList";
import { MediaGrid } from "./MediaGrid";
import { MediaImage } from "./MediaImage";
import { QualityBadges } from "./QualityBadges";
import { QueryState } from "./States";
import { TrackList } from "./TrackList";

function ParentLink({ id, name }: { id?: string | null; name?: string | null }) {
  if (!id || !name) return null;
  return (
    <Link to={`/item/${id}`} className="w-fit text-sm text-primary-hover hover:underline">
      {name}
    </Link>
  );
}

/** Jellyfin person types that have a translation. */
const PERSON_TYPES = ["Actor", "Director", "Writer", "Producer", "Composer", "GuestStar"] as const;

function Cast({ item }: { item: BaseItemDto }) {
  const { t } = useTranslation();
  const people = item.People?.slice(0, 20) ?? [];
  if (!people.length) return null;
  const translateType = (type?: string) => {
    const known = PERSON_TYPES.find((name) => name === type);
    return known ? t(`person.${known}`) : type;
  };
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t("detail.cast")}</h2>
      <ul className="flex gap-4 overflow-x-auto pb-2">
        {people.map((person, index) => (
          <li key={`${person.Id}-${index}`} className="w-24 shrink-0 text-center">
            <MediaImage
              image={
                person.Id && person.PrimaryImageTag
                  ? { itemId: person.Id, type: "Primary", tag: person.PrimaryImageTag }
                  : null
              }
              width={200}
              placeholder="person"
              className="mx-auto size-24 rounded-full border"
            />
            <p className="mt-2 truncate text-sm font-medium">{person.Name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {person.Role || translateType(person.Type)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ArtistAlbums({ artistId }: { artistId: string }) {
  const { t } = useTranslation();
  const query = useQuery(`artist-albums|${artistId}`, (c) => fetchArtistAlbums(c, artistId));
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t("music.albums")}</h2>
      <QueryState query={query}>{(albums) => <MediaGrid items={albums} />}</QueryState>
    </section>
  );
}

export function MediaDetail({ item }: { item: BaseItemDto }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const device = useCastStore((s) => s.device);
  const music =
    item.Type === "MusicAlbum" || item.Type === "MusicArtist" || item.Type === "Playlist";
  const backdrop = backdropRef(item);
  const video = item.MediaType === "Video" || item.Type === "Series";

  const facts = [
    item.ProductionYear,
    item.RunTimeTicks && item.Type !== "Series"
      ? t("detail.minutes", { value: ticksToMinutes(item.RunTimeTicks) })
      : null,
    item.OfficialRating,
    item.CommunityRating != null ? `★ ${item.CommunityRating.toFixed(1)}` : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-8">
      <header className="relative overflow-hidden rounded-xl border bg-card">
        {backdrop && (
          <div className="absolute inset-0" aria-hidden>
            <MediaImage image={backdrop} width={1920} className="size-full opacity-30" />
            <div className="absolute inset-0 bg-gradient-to-t from-background to-transparent" />
          </div>
        )}
        <div className="relative flex gap-6 p-6">
          <MediaImage
            image={posterRef(item)}
            width={480}
            placeholder={music ? (item.Type === "MusicArtist" ? "person" : "music") : "media"}
            className={cn(
              "w-48 shrink-0 self-start border",
              music ? "aspect-square" : "aspect-[2/3]",
              item.Type === "MusicArtist" ? "rounded-full" : "rounded-lg",
            )}
          />
          <div className="flex min-w-0 flex-col gap-3">
            <ParentLink id={item.SeriesId} name={item.SeriesName} />
            <ParentLink id={item.AlbumArtists?.[0]?.Id} name={item.AlbumArtist} />
            {item.Type === "Playlist" && (
              <p className="text-sm text-muted-foreground">{t("music.playlist")}</p>
            )}
            {item.Type === "Playlist" && item.Id && (
              <PlaylistActions id={item.Id} name={item.Name ?? ""} />
            )}
            <h1 className="text-3xl font-semibold">{item.Name}</h1>
            <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
              {facts.map((fact) => (
                <span key={String(fact)}>{fact}</span>
              ))}
              <QualityBadges item={item} />
            </p>
            {!!item.Genres?.length && (
              <p className="text-sm text-muted-foreground">{item.Genres.join(" · ")}</p>
            )}
            {video && (
              <div className="flex items-center gap-2">
                {/* A series is played and downloaded from its episodes. */}
                <Button
                  size="lg"
                  disabled={item.MediaType !== "Video"}
                  onClick={() => navigate(`/play/${item.Id}`)}
                >
                  {device ? <CastIcon /> : <Play />}
                  {device ? t("cast.playOn", { name: device.name }) : t("detail.play")}
                </Button>
                {item.MediaType === "Video" && item.Id && (
                  <DownloadButton itemIds={[item.Id]} title={item.Name ?? ""} />
                )}
                {item.MediaType === "Video" && item.Id && (
                  <CastButton itemId={item.Id} title={item.Name ?? ""} />
                )}
              </div>
            )}
            {item.Overview && (
              <p className="max-w-3xl leading-relaxed whitespace-pre-line select-text">
                {item.Overview}
              </p>
            )}
          </div>
        </div>
      </header>

      {item.Type === "Series" && item.Id && (
        <EpisodeList
          seriesId={item.Id}
          selected={params.get("season")}
          onSelect={(season) => setParams({ season }, { replace: true })}
        />
      )}
      {item.Type === "MusicAlbum" && item.Id && <TrackList albumId={item.Id} />}
      {item.Type === "Playlist" && item.Id && <TrackList albumId={item.Id} playlist />}
      {item.Type === "MusicArtist" && item.Id && (
        <>
          <ArtistPlay artistId={item.Id} />
          <ArtistAlbums artistId={item.Id} />
        </>
      )}
      <Cast item={item} />
    </div>
  );
}
