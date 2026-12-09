import { Link } from "react-router";
import { posterRef } from "@/lib/jellyfin/images";
import type { BaseItemDto } from "@/lib/jellyfin/items";
import { cn } from "@/lib/utils";
import { subtitleOf, titleOf } from "@/lib/utils/media";
import { MediaImage } from "./MediaImage";
import { QualityBadges } from "./QualityBadges";

const isMusic = (item: BaseItemDto) =>
  item.Type === "MusicAlbum" ||
  item.Type === "MusicArtist" ||
  item.Type === "Audio" ||
  item.Type === "Playlist";

export function MediaCard({ item, className }: { item: BaseItemDto; className?: string }) {
  const progress = item.UserData?.PlayedPercentage;
  const artist = item.Type === "MusicArtist";
  const subtitle = subtitleOf(item);
  // Tracks have no page of their own: they open their album.
  const target = item.Type === "Audio" ? (item.AlbumId ?? item.Id) : item.Id;

  return (
    <Link to={`/item/${target}`} className={cn("group flex flex-col gap-2 rounded-lg", className)}>
      <div className="relative">
        <MediaImage
          image={posterRef(item)}
          width={360}
          placeholder={artist ? "person" : isMusic(item) ? "music" : "media"}
          className={cn(
            "w-full border transition duration-200 group-hover:border-primary-hover",
            isMusic(item) ? "aspect-square" : "aspect-[2/3]",
            artist ? "rounded-full" : "rounded-lg",
          )}
        />
        <QualityBadges item={item} className="absolute top-1.5 right-1.5" />
        {!!progress && progress < 100 && (
          <div className="absolute inset-x-2 bottom-2 h-1 overflow-hidden rounded-full bg-black/60">
            <div className="h-full bg-primary-hover" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>
      <div className={cn("min-w-0", artist && "text-center")}>
        <p className="truncate text-sm font-medium">{titleOf(item)}</p>
        {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
      </div>
    </Link>
  );
}
