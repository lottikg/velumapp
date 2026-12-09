/** Reconciles what was watched offline with what the server knows. */
import type { UserItemDataDto } from "@jellyfin/sdk/lib/generated-client/models/user-item-data-dto";
import { getLibraryApi } from "@jellyfin/sdk/lib/utils/api/library-api";
import { getUserDataApi } from "@jellyfin/sdk/lib/utils/api/user-data-api";
import type { Context } from "@/lib/jellyfin/items";
import { markPlaybackStale } from "@/lib/store/queryCache";
import { listDownloads, markDownloadSynced } from "./commands";
import { pendingSaves } from "./progress";
import type { Download } from "./types";

type ServerState = Partial<
  Pick<UserItemDataDto, "LastPlayedDate" | "PlaybackPositionTicks" | "Played">
>;
type Local = Pick<Download, "positionTicks" | "played" | "updatedAt" | "dirty">;

export type Decision =
  | { action: "push" }
  | { action: "adopt"; positionTicks: number; played: boolean }
  | null;

/** The most recent record wins. */
export function reconcile(local: Local, server: ServerState | null | undefined): Decision {
  // Gone from the server, or not visible: nothing to compare with.
  if (!server) return null;
  const serverTime = server.LastPlayedDate ? Date.parse(server.LastPlayedDate) : 0;
  if (local.dirty && local.updatedAt > serverTime) return { action: "push" };
  const positionTicks = server.PlaybackPositionTicks ?? 0;
  const played = server.Played ?? false;
  const same = positionTicks === local.positionTicks && played === local.played;
  return local.dirty || !same ? { action: "adopt", positionTicks, played } : null;
}

const BATCH = 50;

async function run({ api, userId }: Context, serverId: string) {
  await pendingSaves();
  // Songs have no resume point to reconcile.
  const downloads = (await listDownloads(serverId, userId)).filter((d) => !d.music);
  let pushed = false;
  for (let from = 0; from < downloads.length; from += BATCH) {
    const batch = downloads.slice(from, from + BATCH);
    const { data } = await getLibraryApi(api).getItems({
      userId,
      ids: batch.map((d) => d.itemId),
      enableUserData: true,
    });
    const server = new Map((data.Items ?? []).map((item) => [item.Id, item.UserData]));
    for (const local of batch) {
      const decision = reconcile(local, server.get(local.itemId));
      if (!decision) continue;
      if (decision.action === "push") {
        await getUserDataApi(api).updateItemUserData({
          itemId: local.itemId,
          userId,
          updateUserItemDataDto: {
            PlaybackPositionTicks: local.positionTicks,
            Played: local.played,
            LastPlayedDate: new Date(local.updatedAt).toISOString(),
          },
        });
        pushed = true;
      }
      const result = decision.action === "adopt" ? decision : local;
      await markDownloadSynced(local.id, local.updatedAt, result.positionTicks, result.played);
    }
  }
  if (pushed) markPlaybackStale();
}

const running = new Map<string, Promise<void>>();

/** Only one run per account at a time. What fails stays pending. */
export function syncProgress(context: Context, serverId: string): Promise<void> {
  const account = `${serverId}|${context.userId}`;
  let current = running.get(account);
  if (!current) {
    current = run(context, serverId).finally(() => running.delete(account));
    running.set(account, current);
  }
  return current;
}
