// Copies the profile between this device and the account: the newer save wins.
import type { ApiError } from "../exercises/types";
import type { ProfileStore } from "../profile/store";
import type { SavedProfile } from "../profile/types";
import type { ProfileApi, RemoteProfile } from "./profileApi";

/**
 * - `synced`: both sides hold the same profile.
 * - `pending`: an unfinished form stopped the download.
 * - `empty`: neither side has a profile.
 */
export type SyncOutcome =
  | { kind: "synced"; changedDevice: boolean }
  | { kind: "pending" }
  | { kind: "empty" }
  | { kind: "failed"; error: ApiError };

/** What a sync works on. */
export interface SyncPorts {
  store: ProfileStore;
  api: ProfileApi;
}

/**
 * Writes the account's profile to the device.
 * @param store - the device.
 * @param remote - the account's profile.
 * @returns the outcome.
 */
async function download(store: ProfileStore, remote: RemoteProfile): Promise<SyncOutcome> {
  const taken = await store.adoptProfile(remote.body, remote.savedAt);
  return taken ? { kind: "synced", changedDevice: true } : { kind: "pending" };
}

/**
 * Sends the device's profile. The server answers with the winner, which is its
 * own when another device saved later in the meantime.
 * @param ports - the device and the account.
 * @param local - the device's profile.
 * @returns the outcome.
 */
async function upload({ store, api }: SyncPorts, local: SavedProfile): Promise<SyncOutcome> {
  const result = await api.put({ body: local.body, savedAt: local.savedAt });
  if (!result.ok) return { kind: "failed", error: result.error };
  if (result.data.savedAt > local.savedAt) return download(store, result.data);
  return { kind: "synced", changedDevice: false };
}

/**
 * Brings both sides to the newer profile. Call it only for the account that
 * owns this device's data.
 * @param ports - the device and the account.
 * @returns what happened. It rejects only when the device storage fails.
 */
export async function syncProfile(ports: SyncPorts): Promise<SyncOutcome> {
  const { profile: local } = await ports.store.read();
  const remote = await ports.api.get();
  if (!remote.ok) {
    if (remote.error.code !== "not_found") return { kind: "failed", error: remote.error };
    return local === undefined ? { kind: "empty" } : upload(ports, local);
  }
  if (local === undefined || remote.data.savedAt > local.savedAt) return download(ports.store, remote.data);
  if (local.savedAt > remote.data.savedAt) return upload(ports, local);
  return { kind: "synced", changedDevice: false };
}
