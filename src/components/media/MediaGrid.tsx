import { Link } from "react-router";
import { posterRef } from "@/lib/jellyfin/images";
import type { BaseItemDto } from "@/lib/jellyfin/items";
import { subtitleOf, titleOf } from "@/lib/utils/media";
import { MediaCard } from "./MediaCard";
import { MediaImage } from "./MediaImage";
import { QualityBadges } from "./QualityBadges";

export function MediaGrid({ items }: { items: BaseItemDto[] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-4">
      {items.map((item) => (
        <MediaCard key={item.Id} item={item} />
      ))}
    </div>
  );
}

export function MediaList({ items }: { items: BaseItemDto[] }) {
  return (
    <ul className="flex flex-col divide-y">
      {items.map((item) => (
        <li key={item.Id}>
          <Link
            to={`/item/${item.Id}`}
            className="flex items-center gap-4 px-2 py-2 transition-colors hover:bg-accent"
          >
            <MediaImage image={posterRef(item)} width={120} className="h-16 w-11 shrink-0 rounded" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{titleOf(item)}</p>
              <p className="truncate text-xs text-muted-foreground">{subtitleOf(item)}</p>
            </div>
            <QualityBadges item={item} />
            {item.CommunityRating != null && (
              <span className="w-12 text-right text-sm text-muted-foreground">
                ★ {item.CommunityRating.toFixed(1)}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Horizontally scrolling strip used on the home and search screens. */
export function MediaRow({ title, items }: { title: string; items: BaseItemDto[] }) {
  if (!items.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="flex gap-4 overflow-x-auto pb-2">
        {items.map((item) => (
          <MediaCard key={item.Id} item={item} className="w-36 shrink-0" />
        ))}
      </div>
    </section>
  );
}
