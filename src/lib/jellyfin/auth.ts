import { getUserApi } from "@jellyfin/sdk/lib/utils/api/user-api";
import { createApi } from "./client";

/** Checks that the stored token is still accepted by the server. */
export async function fetchCurrentUser(serverId: string, userId: string, baseUrl: string) {
  const { data } = await getUserApi(createApi(serverId, userId, baseUrl)).getCurrentUser();
  return data;
}
