// @vitest-environment node
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { DB_NAME, EXERCISES_STORE, LISTS_STORE, requestResult, transactionDone } from "../storage/db";
import { readList } from "../exercises/savedLists";
import { indexedDbProfileStore, parseDraftRecord, parseProfileRecord } from "./store";
import { PROFILE, filledValues } from "./testData";
import type { Draft } from "./types";

const DRAFT: Draft = { step: 2, values: filledValues() };

/**
 * Creates the database as version 2 of the app did, with one saved list.
 * @param factory - the IndexedDB factory.
 * @returns when the database is closed again.
 */
async function seedVersion2(factory: IDBFactory): Promise<void> {
  const request = factory.open(DB_NAME, 2);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(LISTS_STORE, { keyPath: "group" });
    request.result.createObjectStore(EXERCISES_STORE, { keyPath: "id" });
  };
  const db = await requestResult(request);
  const tx = db.transaction(LISTS_STORE, "readwrite");
  tx.objectStore(LISTS_STORE).put({ group: "legs", items: [], savedAt: 1000 });
  await transactionDone(tx);
  db.close();
}

describe("profile store", () => {
  it("starts empty", async () => {
    const store = indexedDbProfileStore(new IDBFactory());
    expect(await store.read()).toEqual({ draft: undefined, profile: undefined });
  });

  it("keeps a draft and discards it", async () => {
    const store = indexedDbProfileStore(new IDBFactory());
    await store.saveDraft(DRAFT);
    expect((await store.read()).draft).toEqual(DRAFT);
    await store.discardDraft();
    expect((await store.read()).draft).toBeUndefined();
  });

  it("replaces the draft with the profile", async () => {
    const store = indexedDbProfileStore(new IDBFactory());
    await store.saveDraft(DRAFT);
    await store.saveProfile(PROFILE);
    expect(await store.read()).toEqual({ draft: undefined, profile: PROFILE });
  });

  it("deletes everything", async () => {
    const store = indexedDbProfileStore(new IDBFactory());
    await store.saveProfile(PROFILE);
    await store.saveDraft(DRAFT);
    await store.deleteAll();
    expect(await store.read()).toEqual({ draft: undefined, profile: undefined });
  });

  // A draft write that already started cannot be cancelled. It stays harmless
  // because IndexedDB runs these transactions in the order they were created.
  it("does not bring back a draft written just before saving the profile", async () => {
    const store = indexedDbProfileStore(new IDBFactory());
    const late = store.saveDraft(DRAFT);
    await Promise.all([late, store.saveProfile(PROFILE)]);
    expect((await store.read()).draft).toBeUndefined();
  });

  it("does not bring back a draft written just before deleting", async () => {
    const store = indexedDbProfileStore(new IDBFactory());
    const late = store.saveDraft(DRAFT);
    await Promise.all([late, store.deleteAll()]);
    expect((await store.read()).draft).toBeUndefined();
  });

  it("upgrades a version 2 database without losing the saved lists", async () => {
    const factory = new IDBFactory();
    await seedVersion2(factory);
    await indexedDbProfileStore(factory).saveProfile(PROFILE);
    expect(await readList(factory, "legs")).toEqual({ items: [], savedAt: 1000 });
  });
});

describe("stored records", () => {
  it("fills fields an older draft did not have", () => {
    const old = { step: 2, values: { weightKg: "70", sex: "male" } };
    expect(parseDraftRecord(old)).toMatchObject({
      step: 2,
      values: { weightKg: "70", sex: "male", sessionMinutes: "", equipment: [] },
    });
  });

  it("drops unknown choices", () => {
    const record = { step: 9, values: { sex: "x", trainingDays: "99", injuries: ["knee", "elbow", 3] } };
    expect(parseDraftRecord(record)).toMatchObject({
      step: 1,
      values: { sex: "", trainingDays: "", injuries: ["knee"] },
    });
  });

  it("drops numbers the selects cannot show", () => {
    const prefs = { trainingDays: 99, sessionMinutes: 2.5 };
    expect(parseProfileRecord({ ...PROFILE, prefs })?.prefs).toEqual({ equipment: [], injuries: [] });
  });

  it("loads a profile without session minutes", () => {
    expect(parseProfileRecord({ ...PROFILE, prefs: { trainingDays: 3 } })?.prefs).toEqual({
      trainingDays: 3,
      equipment: [],
      injuries: [],
    });
  });

  it.each([undefined, null, "text", {}, { body: {}, savedAt: 1 }, { ...PROFILE, savedAt: "now" }])(
    "refuses the wrong shape %#",
    (record) => {
      expect(parseProfileRecord(record)).toBeUndefined();
    },
  );
});
