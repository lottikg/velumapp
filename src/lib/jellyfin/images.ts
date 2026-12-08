import { convertFileSrc } from "@tauri-apps/api/core";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models/base-item-dto";

export type ImageType = "Primary" | "Backdrop" | "Thumb" | "Logo";

/** URL served by the `velum-img` protocol (see `src-tauri/src/media.rs`). */
export function imageUrl(
  serverId: string,
  itemId: string,
  type: ImageType,
  tag: string,
  maxWidth: number,
): string {
  return convertFileSrc(`${serverId}/${itemId}/${type}/${tag}/${maxWidth}`, "velum-img");
}

export interface ImageRef {
  itemId: string;
  type: ImageType;
  tag: string;
}

const ref = (
  itemId: string | null | undefined,
  type: ImageType,
  tag: string | null | undefined,
): ImageRef | null => (itemId && tag ? { itemId, type, tag } : null);

/** Cover art, falling back to the parent for episodes and tracks. */
export function posterRef(item: BaseItemDto): ImageRef | null {
  const own = ref(item.Id, "Primary", item.ImageTags?.Primary);
  // Episode stills are landscape; the series poster fits a portrait card.
  if (item.Type === "Episode") {
    return ref(item.SeriesId, "Primary", item.SeriesPrimaryImageTag) ?? own;
  }
  return own ?? ref(item.AlbumId, "Primary", item.AlbumPrimaryImageTag);
}

export function backdropRef(item: BaseItemDto): ImageRef | null {
  return (
    ref(item.Id, "Backdrop", item.BackdropImageTags?.[0]) ??
    ref(item.ParentBackdropItemId, "Backdrop", item.ParentBackdropImageTags?.[0])
  );
}
