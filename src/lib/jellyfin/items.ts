/** Library queries. All of them go through the SDK and the Tauri adapter. */
import type { Api } from "@jellyfin/sdk";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models/base-item-dto";
import { BaseItemKind } from "@jellyfin/sdk/lib/generated-client/models/base-item-kind";
import { ItemFields } from "@jellyfin/sdk/lib/generated-client/models/item-fields";
import { ItemSortBy } from "@jellyfin/sdk/lib/generated-client/models/item-sort-by";
import { MediaType } from "@jellyfin/sdk/lib/generated-client/models/media-type";
import { SortOrder } from "@jellyfin/sdk/lib/generated-client/models/sort-order";
import { getArtistApi } from "@jellyfin/sdk/lib/utils/api/artist-api";
import { getFilterApi } from "@jellyfin/sdk/lib/utils/api/filter-api";
import { getLibraryApi } from "@jellyfin/sdk/lib/utils/api/library-api";
import { getPlaylistApi } from "@jellyfin/sdk/lib/utils/api/playlist-api";
import { getShowApi } from "@jellyfin/sdk/lib/utils/api/show-api";

export type { BaseItemDto };

export interface Context {
  api: Api;
  userId: string;
}

export interface Page {
  items: BaseItemDto[];
  total: number;
}

export type LibraryKind = "Movie" | "Series" | "MusicAlbum";
export const SORTS = ["name", "year", "rating", "added"] as const;
export type Sort = (typeof SORTS)[number];

export interface Filters {
  sort: Sort;
  descending: boolean;
  genre?: string;
  year?: number;
  minRating?: number;
}

const SORT_BY: Record<Sort, ItemSortBy[]> = {
  name: [ItemSortBy.SortName],
  year: [ItemSortBy.ProductionYear, ItemSortBy.SortName],
  rating: [ItemSortBy.CommunityRating, ItemSortBy.SortName],
  added: [ItemSortBy.DateCreated, ItemSortBy.SortName],
};

/** Stream details are needed for the quality badges. */
const CARD_FIELDS = [ItemFields.MediaStreams];

const page = (data: { Items?: BaseItemDto[] | null; TotalRecordCount?: number }): Page => ({
  items: data.Items ?? [],
  total: data.TotalRecordCount ?? data.Items?.length ?? 0,
});

export async function fetchLibrary(
  { api, userId }: Context,
  kind: LibraryKind,
  filters: Filters,
  startIndex: number,
  limit: number,
): Promise<Page> {
  const { data } = await getLibraryApi(api).getItems({
    userId,
    includeItemTypes: [kind],
    recursive: true,
    sortBy: SORT_BY[filters.sort],
    sortOrder: [filters.descending ? SortOrder.Descending : SortOrder.Ascending],
    genres: filters.genre ? [filters.genre] : undefined,
    years: filters.year ? [filters.year] : undefined,
    minCommunityRating: filters.minRating,
    fields: CARD_FIELDS,
    startIndex,
    limit,
  });
  return page(data);
}

export async function fetchFilterOptions({ api, userId }: Context, kind: LibraryKind) {
  const { data } = await getFilterApi(api).getQueryFiltersLegacy({
    userId,
    includeItemTypes: [kind],
  });
  return {
    genres: data.Genres ?? [],
    years: [...(data.Years ?? [])].sort((a, b) => b - a),
  };
}

export async function fetchResume({ api, userId }: Context): Promise<BaseItemDto[]> {
  const { data } = await getLibraryApi(api).getResumeItems({
    userId,
    mediaTypes: [MediaType.Video],
    fields: CARD_FIELDS,
    limit: 20,
  });
  return data.Items ?? [];
}

export async function fetchLatest({ api, userId }: Context): Promise<BaseItemDto[]> {
  const { data } = await getLibraryApi(api).getLatestMedia({
    userId,
    // New episodes are grouped under their series by the server.
    includeItemTypes: [BaseItemKind.Movie, BaseItemKind.Episode],
    groupItems: true,
    fields: CARD_FIELDS,
    limit: 20,
  });
  return data;
}

export async function fetchItem({ api, userId }: Context, itemId: string): Promise<BaseItemDto> {
  const { data } = await getLibraryApi(api).getItem({ userId, itemId });
  return data;
}

export async function fetchSeasons({ api, userId }: Context, seriesId: string) {
  const { data } = await getShowApi(api).getSeasons({ userId, seriesId });
  return data.Items ?? [];
}

export async function fetchEpisodes({ api, userId }: Context, seriesId: string, seasonId: string) {
  const { data } = await getShowApi(api).getEpisodes({
    userId,
    seriesId,
    seasonId,
    fields: [ItemFields.Overview, ItemFields.MediaStreams],
  });
  return data.Items ?? [];
}

export async function fetchTracks({ api, userId }: Context, albumId: string) {
  const { data } = await getLibraryApi(api).getItems({
    userId,
    parentId: albumId,
    // For the file format shown in the list.
    fields: [ItemFields.MediaSources],
    sortBy: [ItemSortBy.ParentIndexNumber, ItemSortBy.IndexNumber, ItemSortBy.SortName],
  });
  return data.Items ?? [];
}

/** Every track by an artist, album by album. */
export async function fetchArtistTracks({ api, userId }: Context, artistId: string) {
  const { data } = await getLibraryApi(api).getItems({
    userId,
    albumArtistIds: [artistId],
    includeItemTypes: [BaseItemKind.Audio],
    recursive: true,
    fields: [ItemFields.MediaSources],
    sortBy: [
      ItemSortBy.ProductionYear,
      ItemSortBy.Album,
      ItemSortBy.ParentIndexNumber,
      ItemSortBy.IndexNumber,
    ],
  });
  return data.Items ?? [];
}

export async function fetchArtistAlbums({ api, userId }: Context, artistId: string) {
  const { data } = await getLibraryApi(api).getItems({
    userId,
    albumArtistIds: [artistId],
    includeItemTypes: [BaseItemKind.MusicAlbum],
    recursive: true,
    sortBy: [ItemSortBy.ProductionYear, ItemSortBy.SortName],
    sortOrder: [SortOrder.Descending],
  });
  return data.Items ?? [];
}

export async function fetchArtists(
  { api, userId }: Context,
  startIndex: number,
  limit: number,
  searchTerm?: string,
): Promise<Page> {
  const { data } = await getArtistApi(api).getAlbumArtists({
    userId,
    startIndex,
    limit,
    searchTerm,
    sortBy: [ItemSortBy.SortName],
  });
  return page(data);
}

export const SEARCH_GROUPS = ["movies", "shows", "episodes", "artists", "albums", "tracks"] as const;
export type SearchGroup = (typeof SEARCH_GROUPS)[number];
export type SearchResults = Record<SearchGroup, BaseItemDto[]>;

export async function search(context: Context, term: string): Promise<SearchResults> {
  const { api, userId } = context;
  const byKind = async (kind: BaseItemKind) => {
    const { data } = await getLibraryApi(api).getItems({
      userId,
      searchTerm: term,
      includeItemTypes: [kind],
      recursive: true,
      fields: CARD_FIELDS,
      limit: 18,
    });
    return data.Items ?? [];
  };
  const [movies, shows, episodes, artists, albums, tracks] = await Promise.all([
    byKind(BaseItemKind.Movie),
    byKind(BaseItemKind.Series),
    byKind(BaseItemKind.Episode),
    fetchArtists(context, 0, 18, term).then((p) => p.items),
    byKind(BaseItemKind.MusicAlbum),
    byKind(BaseItemKind.Audio),
  ]);
  return { movies, shows, episodes, artists, albums, tracks };
}

/** The user's music playlists. Video ones are left out. */
export async function fetchPlaylists(
  { api, userId }: Context,
  startIndex: number,
  limit: number,
): Promise<Page> {
  const { data } = await getLibraryApi(api).getItems({
    userId,
    includeItemTypes: [BaseItemKind.Playlist],
    mediaTypes: [MediaType.Audio],
    recursive: true,
    startIndex,
    limit,
    sortBy: [ItemSortBy.SortName],
  });
  return page(data);
}

/** A playlist's tracks, in the playlist's own order. */
export async function fetchPlaylistTracks({ api, userId }: Context, playlistId: string) {
  const { data } = await getPlaylistApi(api).getPlaylistItems({
    playlistId,
    userId,
    fields: [ItemFields.MediaSources],
  });
  return data.Items ?? [];
}
