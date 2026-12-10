// What the account screen works with, in one object so a test can fake it.
import { authApi, type AuthApi } from "../auth/api";
import { indexedDbProfileStore, type ProfileStore } from "../profile/store";
import { indexedDbOwnerStore, type OwnerStore } from "./owner";
import { profileApi, type ProfileApi } from "./profileApi";
import { syncProfile } from "./profileSync";

/** The device and the server. */
export interface AccountServices {
  auth: AuthApi;
  api: ProfileApi;
  store: ProfileStore;
  owner: OwnerStore;
}

/**
 * @param factory - `indexedDB` in the browser.
 * @returns the real services.
 */
export function accountServices(factory: IDBFactory): AccountServices {
  return {
    auth: authApi,
    api: profileApi,
    store: indexedDbProfileStore(factory),
    owner: indexedDbOwnerStore(factory),
  };
}

/**
 * Sends a just-saved profile, if the signed-in account is the one that agreed.
 * It stays quiet: offline or signed out, the next manual sync catches up.
 * @param services - the device and the server.
 * @returns true when the account's newer profile replaced the one on the device.
 */
export async function syncAfterSave(services: AccountServices): Promise<boolean> {
  const owner = await services.owner.read();
  if (owner === undefined) return false;
  const user = await services.auth.me();
  if (!user.ok || user.data.id !== owner) return false;
  const outcome = await syncProfile(services);
  return outcome.kind === "synced" && outcome.changedDevice;
}
