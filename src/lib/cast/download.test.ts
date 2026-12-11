import { describe, expect, it, vi } from "vitest";
import type { Download } from "@/lib/downloads/types";
import { DEFAULT_SUBTITLE_STYLE } from "@/lib/utils/subtitleStyle";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => {}), convertFileSrc: String }));

const { castProblem, prepareDownloadCast } = await import("./download");

const video = { Type: "Video", Index: 0, Codec: "h264", Width: 1920, BitDepth: 8, Level: 40 };
const aac = { Type: "Audio", Index: 1, Codec: "aac", IsDefault: true };

const film = (changes: Partial<Download> = {}, streams: object[] = [video, aac]): Download =>
  ({
    id: "d1",
    itemId: "item",
    mediaSourceId: "src",
    kind: "original",
    videoFile: "video.mp4",
    music: null,
    played: false,
    positionTicks: 600_000_000,
    subtitles: [{ index: 2, label: "English", language: "eng", path: "/x", file: "sub-2.vtt" }],
    meta: {
      name: "Film",
      runtimeTicks: 72_000_000_000,
      audioIndex: 1,
      source: { Bitrate: 8_000_000, MediaStreams: streams },
      segments: [],
    },
    ...changes,
  }) as unknown as Download;

describe("casting a download", () => {
  it("accepts a file the Chromecast plays as it is", () => {
    expect(castProblem(film())).toBeNull();
    expect(
      castProblem(
        film({ videoFile: "video.webm" }, [
          { ...video, Codec: "vp8" },
          { ...aac, Codec: "opus" },
        ]),
      ),
    ).toBeNull();
  });

  it("names what keeps a download from being cast", () => {
    expect(castProblem(film({ kind: "converted" }))).toBe("notOriginal");
    expect(castProblem(film({ videoFile: "video.mkv" }))).toBe("container");
    expect(castProblem(film({}, [{ ...video, Codec: "hevc" }, aac]))).toBe("video");
    expect(castProblem(film({}, [{ ...video, BitDepth: 10 }, aac]))).toBe("video");
    expect(castProblem(film({}, [{ ...video, Level: 51 }, aac]))).toBe("video");
    expect(castProblem(film({}, [{ ...video, Width: 3840 }, aac]))).toBe("video");
    expect(castProblem(film({}, [video, { ...aac, Codec: "ac3" }]))).toBe("audio");
    // Another track than the one the file plays cannot be chosen on the device.
    expect(castProblem(film({}, [video, aac, { ...aac, Index: 2, IsDefault: false }]))).toBeNull();
    const chosen = film({}, [video, aac, { ...aac, Index: 2, IsDefault: false }]);
    chosen.meta.audioIndex = 2;
    expect(castProblem(chosen)).toBe("audio");
  });

  it("serves the file by name and starts where the download stopped", () => {
    const { media, request } = prepareDownloadCast(
      film(),
      { subtitleIndex: 2 },
      DEFAULT_SUBTITLE_STYLE,
      { direct: 0.4, converted: 0 },
    );
    expect(request).toMatchObject({
      downloadId: "d1",
      path: "/video.mp4",
      hls: false,
      container: "mp4",
      startSeconds: 60,
    });
    expect(request.subtitles).toHaveLength(11);
    expect(request.subtitles?.every((s) => s.path.startsWith("/sub-2.vtt"))).toBe(true);
    expect(media).toMatchObject({ downloadId: "d1", audio: [], method: "DirectPlay" });
    expect(media.subtitleOffsets).toHaveLength(11);
  });

  it("sends no subtitle unless one is asked for", () => {
    const { request, media } = prepareDownloadCast(
      film(),
      {},
      DEFAULT_SUBTITLE_STYLE,
      { direct: 0, converted: 0 },
    );
    expect(request.subtitles).toEqual([]);
    expect(request.activeSubtitle).toBeNull();
    expect(media.subtitleOffsets).toEqual([]);
  });

  it("casts a version the server made for the Chromecast, as a playlist", () => {
    const tv = film({ kind: "converted", forTv: true, videoFile: "index.m3u8" });
    expect(castProblem(tv)).toBeNull();
    const { request, media } = prepareDownloadCast(
      tv,
      { subtitleIndex: 2 },
      DEFAULT_SUBTITLE_STYLE,
      { direct: 0, converted: 0.2 },
    );
    expect(request).toMatchObject({ path: "/index.m3u8", hls: true, container: null });
    // Changing the track reloads an HLS stream with the audio out of sync: one shift only.
    expect(request.subtitles).toHaveLength(1);
    expect(media.method).toBe("Transcode");
  });
});

