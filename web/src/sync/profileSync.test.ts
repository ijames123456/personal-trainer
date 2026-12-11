import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import type { ApiResult } from "../exercises/types";
import { indexedDbProfileStore } from "../profile/store";
import { PROFILE, filledValues } from "../profile/testData";
import type { SavedProfile } from "../profile/types";
import { indexedDbOwnerStore } from "./owner";
import { toWire, type ProfileApi, type RemoteProfile } from "./profileApi";
import { syncProfile } from "./profileSync";

const NOT_FOUND: ApiResult<RemoteProfile> = { ok: false, error: { code: "not_found", message: "profile not found" } };

/** A device profile with data the server must never see. */
const LOCAL: SavedProfile = {
  body: { ...PROFILE.body, bodyFatPercent: 21 },
  prefs: { equipment: ["barbell"], injuries: ["knee"] },
  savedAt: 2000,
};

/**
 * @param savedAt - when the account's profile was saved.
 * @returns an account profile that differs from the device's in weight.
 */
function remoteAt(savedAt: number): RemoteProfile {
  return { body: { ...PROFILE.body, weightKg: 80 }, savedAt };
}

/**
 * @param first - what GET answers.
 * @returns a fake account that accepts every PUT.
 */
function fakeApi(first: ApiResult<RemoteProfile>) {
  return {
    get: vi.fn<ProfileApi["get"]>(() => Promise.resolve(first)),
    put: vi.fn<ProfileApi["put"]>((data) => Promise.resolve({ ok: true, data })),
  };
}

/**
 * @param local - the profile on the device, if any.
 * @returns a real store on a fake IndexedDB.
 */
async function device(local?: SavedProfile) {
  const store = indexedDbProfileStore(new IDBFactory());
  if (local !== undefined) await store.saveProfile(local);
  return store;
}

describe("toWire", () => {
  it("sends exactly the seven fields, never body fat or injuries", () => {
    expect(Object.keys(toWire(LOCAL)).sort()).toEqual(
      ["activity_level", "birth_year", "goal", "height_cm", "saved_at", "sex", "weight_kg"],
    );
  });
});

describe("syncProfile", () => {
  it("uploads when the account has no profile", async () => {
    const api = fakeApi(NOT_FOUND);
    const outcome = await syncProfile({ store: await device(LOCAL), api });
    expect(outcome).toEqual({ kind: "synced", changedDevice: false });
    expect(api.put).toHaveBeenCalledWith({ body: LOCAL.body, savedAt: 2000 });
  });

  it("takes a newer account profile and keeps what only the device has", async () => {
    const store = await device(LOCAL);
    const api = fakeApi({ ok: true, data: remoteAt(3000) });
    expect(await syncProfile({ store, api })).toEqual({ kind: "synced", changedDevice: true });
    const { profile } = await store.read();
    expect(profile?.body).toEqual({ ...PROFILE.body, weightKg: 80, bodyFatPercent: 21 });
    expect(profile?.prefs).toEqual(LOCAL.prefs);
    expect(api.put).not.toHaveBeenCalled();
  });

  it("uploads a newer device profile", async () => {
    const api = fakeApi({ ok: true, data: remoteAt(1000) });
    await syncProfile({ store: await device(LOCAL), api });
    expect(api.put).toHaveBeenCalledOnce();
  });

  it("does nothing when both were saved at the same time", async () => {
    const store = await device(LOCAL);
    const api = fakeApi({ ok: true, data: remoteAt(2000) });
    expect(await syncProfile({ store, api })).toEqual({ kind: "synced", changedDevice: false });
    expect(api.put).not.toHaveBeenCalled();
    expect((await store.read()).profile?.body.weightKg).toBe(70);
  });

  it("does not overwrite an open form", async () => {
    const store = await device(LOCAL);
    await store.saveDraft({ step: 1, values: filledValues() });
    const outcome = await syncProfile({ store, api: fakeApi({ ok: true, data: remoteAt(3000) }) });
    expect(outcome).toEqual({ kind: "pending" });
    expect((await store.read()).profile?.savedAt).toBe(2000);
  });

  it("downloads to an empty device", async () => {
    const store = await device();
    await syncProfile({ store, api: fakeApi({ ok: true, data: remoteAt(3000) }) });
    expect((await store.read()).profile?.body.weightKg).toBe(80);
  });

  it("reports an error and changes nothing", async () => {
    const error = { code: "network", message: "could not reach the server" };
    const api = fakeApi({ ok: false, error });
    expect(await syncProfile({ store: await device(LOCAL), api })).toEqual({ kind: "failed", error });
    expect(api.put).not.toHaveBeenCalled();
  });
});

describe("owner", () => {
  it("is forgotten when the user deletes the data", async () => {
    const factory = new IDBFactory();
    const owner = indexedDbOwnerStore(factory);
    await owner.agree("u_1", "profile");
    expect(await owner.read()).toEqual({ userId: "u_1", profile: true, training: false });
    await indexedDbProfileStore(factory).deleteAll();
    expect(await owner.read()).toBeUndefined();
  });
});
