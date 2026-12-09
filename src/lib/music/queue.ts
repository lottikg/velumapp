/** Pure operations on the play queue. */

/** A track as placed in the queue; the same track may be there twice. */
export type Entry<T> = T & {
  key: string;
  /** Place in the unshuffled order. */
  order: number;
};

let created = 0;

export const entries = <T>(tracks: T[], from = 0, step = 1): Entry<T>[] =>
  tracks.map((track, i) => ({ ...track, key: `q${++created}`, order: from + i * step }));

export function shuffled<T>(items: T[], random = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Keeps what was already heard and the current track; shuffles the rest. */
export const shuffleUpcoming = <T>(queue: Entry<T>[], index: number, random = Math.random) => [
  ...queue.slice(0, index + 1),
  ...shuffled(queue.slice(index + 1), random),
];

export function restoreOrder<T>(queue: Entry<T>[], index: number) {
  const current = queue[index]?.key;
  const restored = [...queue].sort((a, b) => a.order - b.order);
  return { queue: restored, index: Math.max(0, restored.findIndex((e) => e.key === current)) };
}

/** Places tracks right after the current one, also in the unshuffled order. */
export function insertNext<T>(queue: Entry<T>[], index: number, tracks: T[]): Entry<T>[] {
  const after = queue[index].order;
  const following = Math.min(...queue.map((e) => e.order).filter((o) => o > after), after + 1);
  const added = entries(tracks, 0, 0).map((e, i) => ({
    ...e,
    order: after + ((following - after) * (i + 1)) / (tracks.length + 1),
  }));
  return [...queue.slice(0, index + 1), ...added, ...queue.slice(index + 1)];
}

export function append<T>(queue: Entry<T>[], tracks: T[]): Entry<T>[] {
  const last = Math.max(-1, ...queue.map((e) => e.order));
  return [...queue, ...entries(tracks, last + 1)];
}
