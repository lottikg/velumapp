import type { BaseItemDto } from "@/lib/jellyfin/items";
import { cn } from "@/lib/utils";
import { qualityBadges } from "@/lib/utils/media";

export function QualityBadges({ item, className }: { item: BaseItemDto; className?: string }) {
  const badges = qualityBadges(item);
  if (!badges.length) return null;
  return (
    <span className={cn("flex gap-1", className)}>
      {badges.map((badge) => (
        <span
          key={badge}
          className="rounded bg-black/75 px-1.5 py-0.5 text-[0.65rem] font-semibold text-white"
        >
          {badge}
        </span>
      ))}
    </span>
  );
}
