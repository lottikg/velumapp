import type { ChapterInfo } from "@jellyfin/sdk/lib/generated-client/models/chapter-info";
import { MediaSegmentType } from "@jellyfin/sdk/lib/generated-client/models/media-segment-type";
import { getMediaSegmentApi } from "@jellyfin/sdk/lib/utils/api/media-segment-api";
import type { BaseItemDto, Context } from "./items";

export interface Segment {
  kind: "intro" | "credits";
  /** Seconds from the beginning. */
  start: number;
  end: number;
}

const TICKS_PER_SECOND = 10_000_000;

const INTRO_NAMES = /^(intro|introduction|introdução|opening|abertura)$/i;
const CREDITS_NAMES = /^(outro|credits|end credits|closing credits|créditos|créditos finais|encerramento)$/i;
/** A longer "opening" chapter is probably part of the story. */
const MAX_INTRO_SECONDS = 150;
/** Credits are only believed near the end. */
const CREDITS_AFTER = 0.75;

/** Guesses segments from chapter names, for servers without segment data. */
export function segmentsFromChapters(chapters: ChapterInfo[], runtimeTicks: number): Segment[] {
  const runtime = runtimeTicks / TICKS_PER_SECOND;
  const starts = chapters.map((c) => (c.StartPositionTicks ?? 0) / TICKS_PER_SECOND);
  return chapters.flatMap((chapter, i): Segment[] => {
    const name = chapter.Name?.trim() ?? "";
    const start = starts[i];
    const end = starts[i + 1] ?? runtime;
    if (end <= start) return [];
    if (INTRO_NAMES.test(name) && end - start <= MAX_INTRO_SECONDS) {
      return [{ kind: "intro", start, end }];
    }
    if (CREDITS_NAMES.test(name) && start >= runtime * CREDITS_AFTER) {
      return [{ kind: "credits", start, end }];
    }
    return [];
  });
}

/** Server media segments, or chapters when there are none. */
export async function fetchSegments(context: Context, item: BaseItemDto): Promise<Segment[]> {
  let segments: Segment[] = [];
  try {
    const { data } = await getMediaSegmentApi(context.api).getItemSegments({
      itemId: item.Id!,
      includeSegmentTypes: [MediaSegmentType.Intro, MediaSegmentType.Outro],
    });
    segments = (data.Items ?? []).flatMap((s): Segment[] => {
      const start = (s.StartTicks ?? 0) / TICKS_PER_SECOND;
      const end = (s.EndTicks ?? 0) / TICKS_PER_SECOND;
      if (end <= start) return [];
      return [{ kind: s.Type === MediaSegmentType.Intro ? "intro" : "credits", start, end }];
    });
  } catch {
    // Optional data: fall back to the chapters.
  }
  return segments.length
    ? segments
    : segmentsFromChapters(item.Chapters ?? [], item.RunTimeTicks ?? 0);
}

/** The segment being played, ignoring its last second. */
export const segmentAt = (segments: Segment[], time: number) =>
  segments.find((s) => time >= s.start && time < s.end - 1);
