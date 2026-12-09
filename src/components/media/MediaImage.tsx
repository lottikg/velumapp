import { Clapperboard, Disc3, UserRound } from "lucide-react";
import { useState } from "react";
import { selectActiveServer, useServerStore } from "@/lib/store/serverStore";
import { imageUrl, type ImageRef } from "@/lib/jellyfin/images";
import { cn } from "@/lib/utils";

const PLACEHOLDERS = { media: Clapperboard, music: Disc3, person: UserRound };

interface Props {
  image: ImageRef | null;
  /** Requested pixel width; a bit above the displayed size for sharp screens. */
  width: number;
  placeholder?: keyof typeof PLACEHOLDERS;
  alt?: string;
  className?: string;
}

/** Decorative by default: cards and headers already show the title as text. */
export function MediaImage({ image, width, placeholder = "media", alt = "", className }: Props) {
  const serverId = useServerStore((s) => selectActiveServer(s)?.id ?? "");
  const [failed, setFailed] = useState<string | null>(null);
  const url = image && imageUrl(serverId, image.itemId, image.type, image.tag, width);
  const Placeholder = PLACEHOLDERS[placeholder];

  return (
    <div className={cn("flex items-center justify-center overflow-hidden bg-card", className)}>
      {url && failed !== url ? (
        <img
          src={url}
          alt={alt}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailed(url)}
          className="size-full object-cover"
        />
      ) : (
        <Placeholder className="size-1/4 text-muted-foreground/50" aria-hidden />
      )}
    </div>
  );
}
