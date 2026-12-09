/** Where a list of tracks starts a new part: another album, or another disc. */
export interface Heading {
  album: string | null;
  disc: number | null;
}

interface Track {
  Album?: string | null;
  ParentIndexNumber?: number | null;
}

/**
 * The tracks of an "album" the server put together from more than one: they are
 * grouped by the album written in each file, so their numbers do not mix. Discs
 * are told apart when a group has several. `headings[i]` is set where a part
 * starts. The order inside a part is the server's.
 */
export function arrange<T extends Track>(tracks: T[]): { items: T[]; headings: (Heading | null)[] } {
  const albumOf = (track: T) => track.Album?.trim() ?? "";
  const discOf = (track: T) => track.ParentIndexNumber ?? 1;

  const groups = new Map<string, T[]>();
  for (const track of tracks) {
    const key = albumOf(track);
    groups.set(key, [...(groups.get(key) ?? []), track]);
  }
  const named = groups.size > 1;

  const items: T[] = [];
  const headings: (Heading | null)[] = [];
  for (const [album, group] of groups) {
    const manyDiscs = new Set(group.map(discOf)).size > 1;
    group.forEach((track, i) => {
      const newDisc = manyDiscs && (i === 0 || discOf(track) !== discOf(group[i - 1]));
      const starts = (named && i === 0) || newDisc;
      items.push(track);
      headings.push(
        starts ? { album: named ? album : null, disc: manyDiscs ? discOf(track) : null } : null,
      );
    });
  }
  return { items, headings };
}
