import { beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { createApi } from "./client";
import { nativeAudioIndex, requestPlayback } from "./playback";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("./deviceProfile", () => ({ buildDeviceProfile: () => ({}), webviewCanPlay: () => true }));

const audio = (Index: number, IsDefault = false) => ({ Type: "Audio", Index, IsDefault });

/** A server that direct plays unless told not to. */
function server(streams: object[], defaultIndex: number) {
  const requests: Record<string, unknown>[] = [];
  vi.mocked(invoke).mockImplementation(async (_, args) => {
    const body = JSON.parse((args as { request: { body: string } }).request.body);
    requests.push(body);
    const source = {
      Id: "ms1",
      MediaStreams: streams,
      DefaultAudioStreamIndex: defaultIndex,
      SupportsDirectPlay: body.EnableDirectPlay,
      TranscodingUrl: body.EnableDirectPlay ? null : "/videos/i/master.m3u8?x=1",
    };
    return {
      status: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ PlaySessionId: "p", MediaSources: [source] }),
    };
  });
  return requests;
}

const play = (audioIndex?: number) =>
  requestPlayback({ api: createApi("s", "u", "https://host"), userId: "u" }, "i", {
    startTicks: 0,
    directPlay: true,
    audioIndex,
  });

describe("audio track selection", () => {
  beforeEach(() => {
    vi.mocked(invoke).mockReset();
  });

  it("keeps direct play for the file's own track", async () => {
    const requests = server([audio(1, true), audio(2)], 1);
    expect(await play()).toMatchObject({ method: "DirectPlay", audioIndex: 1 });
    expect(requests).toHaveLength(1);
  });

  it("asks the server for any other track", async () => {
    const requests = server([audio(1, true), audio(2)], 1);
    const playback = await play(2);
    expect(playback.method).not.toBe("DirectPlay");
    expect(playback.audioIndex).toBe(2);
    expect(requests[1]).toMatchObject({
      EnableDirectPlay: false,
      MediaSourceId: "ms1",
      AudioStreamIndex: 2,
    });
  });

  it("honors the user's preferred language from the start", async () => {
    const requests = server([audio(1, true), audio(2)], 2);
    expect((await play()).audioIndex).toBe(2);
    expect(requests).toHaveLength(2);
  });

  it("does not convert files with a single track", async () => {
    const requests = server([audio(1)], 1);
    expect((await play()).method).toBe("DirectPlay");
    expect(requests).toHaveLength(1);
  });

  it("does not guess when the file's default is not the first track", () => {
    const source = { MediaStreams: [audio(1), audio(2, true)] };
    expect(nativeAudioIndex(source as never)).toBeNull();
  });
});
