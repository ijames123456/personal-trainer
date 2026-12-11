// What the account screen works with, in one object so a test can fake it.
import { authApi, type AuthApi } from "../auth/api";
import { indexedDbProfileStore, type ProfileStore } from "../profile/store";
import { indexedDbOwnerStore, type OwnerStore } from "./owner";
import { profileApi, type ProfileApi } from "./profileApi";
import { syncProfile } from "./profileSync";
import { createTrainingRunner, type TrainingRunner } from "./runner";
import { trainingApi } from "./trainingApi";
import { indexedDbTrainingStore } from "./trainingStore";

/** The device and the server. */
export interface AccountServices {
  auth: AuthApi;
  api: ProfileApi;
  store: ProfileStore;
  owner: OwnerStore;
  training: TrainingRunner;
}

/**
 * @param factory - `indexedDB` in the browser.
 * @returns the real services.
 */
export function accountServices(factory: IDBFactory): AccountServices {
  const owner = indexedDbOwnerStore(factory);
  const ports = { api: trainingApi, store: indexedDbTrainingStore(factory), now: Date.now };
  return {
    auth: authApi,
    api: profileApi,
    store: indexedDbProfileStore(factory),
    owner,
    training: createTrainingRunner({ owner, auth: authApi, ports }),
  };
}

/**
 * Sends a just-saved profile, if the signed-in account is the one that agreed.
 * It stays quiet: offline or signed out, the next manual sync catches up.
 * @param services - the device and the server.
 * @returns true when the account's newer profile replaced the one on the device.
 */
export async function syncAfterSave(services: AccountServices): Promise<boolean> {
  const link = await services.owner.read();
  if (link?.profile !== true) return false;
  const user = await services.auth.me();
  if (!user.ok || user.data.id !== link.userId) return false;
  const outcome = await syncProfile(services);
  return outcome.kind === "synced" && outcome.changedDevice;
}

/**
 * Syncs the training log after a save. Quiet too: the runner checks consent and
 * account, and a failure waits for the next manual sync.
 * @param services - the device and the server.
 * @returns true when the device changed.
 */
export async function syncTrainingAfterSave(services: AccountServices): Promise<boolean> {
  const outcome = await services.training.run();
  return outcome.kind === "done" && (outcome.programsChanged || outcome.downloaded > 0);
}
