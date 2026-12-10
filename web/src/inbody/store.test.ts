// @vitest-environment node
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { indexedDbProfileStore } from "../profile/store";
import { PROFILE } from "../profile/testData";
import { DB_NAME, EXERCISES_STORE, LISTS_STORE, PROFILE_STORE, requestResult, transactionDone } from "../storage/db";
import { indexedDbMeasurementStore, parseMeasurementRecord } from "./store";
import type { Measurement } from "./types";

/**
 * @param measuredAt - the key.
 * @returns an invented scan.
 */
function scan(measuredAt: number): Measurement {
  return { measuredAt, values: { weightKg: 70, bmi: null }, extra: Object.fromEntries([["__proto__", 1]]) };
}

/**
 * Creates the database as version 3 of the app did, with one saved profile.
 * @param factory - the IndexedDB factory.
 * @returns when the database is closed again.
 */
async function seedVersion3(factory: IDBFactory): Promise<void> {
  const request = factory.open(DB_NAME, 3);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(LISTS_STORE, { keyPath: "group" });
    request.result.createObjectStore(EXERCISES_STORE, { keyPath: "id" });
    request.result.createObjectStore(PROFILE_STORE);
  };
  const db = await requestResult(request);
  const tx = db.transaction(PROFILE_STORE, "readwrite");
  tx.objectStore(PROFILE_STORE).put(PROFILE, "current");
  await transactionDone(tx);
  db.close();
}

describe("measurement store", () => {
  it("saves and reads in time order", async () => {
    const store = indexedDbMeasurementStore(new IDBFactory());
    await store.saveAll([scan(2), scan(1)]);
    expect(await store.readAll()).toEqual([scan(1), scan(2)]);
  });

  it("upgrades a version 3 database and keeps its data", async () => {
    const factory = new IDBFactory();
    await seedVersion3(factory);
    expect(await indexedDbMeasurementStore(factory).readAll()).toEqual([]);
    expect((await indexedDbProfileStore(factory).read()).profile).toEqual(PROFILE);
  });

  it("writes all scans or none", async () => {
    const store = indexedDbMeasurementStore(new IDBFactory());
    const broken = { values: {}, extra: {} } as unknown as Measurement;
    await expect(store.saveAll([scan(1), broken])).rejects.toThrow();
    expect(await store.readAll()).toEqual([]);
  });

  it("drops a record with a wrong shape", () => {
    expect(parseMeasurementRecord({ measuredAt: 1, values: {} })).toBeUndefined();
    expect(parseMeasurementRecord({ measuredAt: 1, values: {}, extra: { a: "text" } })).toBeUndefined();
    expect(parseMeasurementRecord({ measuredAt: "1", values: {}, extra: {} })).toBeUndefined();
  });

  it("is emptied by Delete my data", async () => {
    const factory = new IDBFactory();
    const store = indexedDbMeasurementStore(factory);
    await store.saveAll([scan(1)]);
    const profiles = indexedDbProfileStore(factory);
    await profiles.saveProfile(PROFILE);
    await profiles.deleteAll();
    expect(await store.readAll()).toEqual([]);
    expect((await profiles.read()).profile).toBeUndefined();
  });
});
