/** Changes to the user's music playlists. Tracks themselves are never touched. */
import { MediaType } from "@jellyfin/sdk/lib/generated-client/models/media-type";
import { getLibraryApi } from "@jellyfin/sdk/lib/utils/api/library-api";
import { getPlaylistApi } from "@jellyfin/sdk/lib/utils/api/playlist-api";
import { markPlaylistsStale } from "@/lib/store/queryCache";
import type { Context } from "./items";

/** Playlists created here are private: sharing is done in Jellyfin. */
export async function createPlaylist(
  { api, userId }: Context,
  name: string,
  trackIds: string[] = [],
): Promise<string> {
  const { data } = await getPlaylistApi(api).createPlaylist({
    createPlaylistDto: {
      Name: name.trim(),
      Ids: trackIds,
      UserId: userId,
      MediaType: MediaType.Audio,
      IsPublic: false,
    },
  });
  markPlaylistsStale();
  return data.Id ?? "";
}

/** What `addToPlaylist` did: songs already in the playlist are not added again. */
export interface Added {
  added: number;
  skipped: number;
}

/** The tracks to add that the playlist does not have yet, each once. */
export function newTracks(wanted: string[], present: Iterable<string>): string[] {
  const have = new Set(present);
  return [...new Set(wanted)].filter((id) => !have.has(id));
}

export async function addToPlaylist(
  { api, userId }: Context,
  id: string,
  trackIds: string[],
): Promise<Added> {
  const { data } = await getPlaylistApi(api).getPlaylistItems({ playlistId: id, userId });
  const fresh = newTracks(
    trackIds,
    (data.Items ?? []).flatMap((item) => (item.Id ? [item.Id] : [])),
  );
  if (fresh.length) {
    await getPlaylistApi(api).addItemToPlaylist({ playlistId: id, ids: fresh, userId });
    markPlaylistsStale();
  }
  return { added: fresh.length, skipped: trackIds.length - fresh.length };
}

/** `entryId` is the track's `PlaylistItemId`: the same song may be there twice. */
export async function removeFromPlaylist({ api }: Context, id: string, entryIds: string[]) {
  await getPlaylistApi(api).removeItemFromPlaylist({ playlistId: id, entryIds });
  markPlaylistsStale();
}

export async function moveInPlaylist(
  { api }: Context,
  id: string,
  entryId: string,
  newIndex: number,
) {
  await getPlaylistApi(api).moveItem({ playlistId: id, itemId: entryId, newIndex });
  markPlaylistsStale();
}

export async function renamePlaylist({ api }: Context, id: string, name: string) {
  await getPlaylistApi(api).updatePlaylist({
    playlistId: id,
    updatePlaylistDto: { Name: name.trim() },
  });
  markPlaylistsStale();
}

/** Only playlists: anything else with this id is refused before asking the server. */
export async function deletePlaylist({ api, userId }: Context, id: string) {
  const { data } = await getLibraryApi(api).getItems({ userId, ids: [id] });
  if (data.Items?.[0]?.Type !== "Playlist") throw new Error("not a playlist");
  await getLibraryApi(api).deleteItem({ itemId: id });
  markPlaylistsStale();
}
