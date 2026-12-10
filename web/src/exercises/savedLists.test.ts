// @vitest-environment node
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { DB_NAME, LISTS_STORE, requestResult, transactionDone } from "../storage/db";
import { readExercise, readList, saveList } from "./savedLists";
import type { Exercise } from "./types";

const SQUAT: Exercise = { id: "e_1", name: "Squat", group: "legs" };
const LUNGE: Exercise = { id: "e_2", name: "Lunge", group: "legs" };

/**
 * Creates the database as version 1 of the app did: only the lists store.
 * @param factory - the IndexedDB factory.
 * @returns the open version 1 database.
 */
function openVersion1(factory: IDBFactory): Promise<IDBDatabase> {
  const request = factory.open(DB_NAME, 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(LISTS_STORE, { keyPath: "group" });
  };
  return requestResult(request);
}

describe("savedLists", () => {
  it("gives back what was saved", async () => {
    const factory = new IDBFactory();
    await saveList(factory, "legs", { items: [SQUAT], savedAt: 1000 });
    expect(await readList(factory, "legs")).toEqual({ items: [SQUAT], savedAt: 1000 });
    expect(await readExercise(factory, "e_1")).toEqual(SQUAT);
  });

  it("answers undefined for what was never saved", async () => {
    const factory = new IDBFactory();
    expect(await readList(factory, "chest")).toBeUndefined();
    expect(await readExercise(factory, "e_9")).toBeUndefined();
  });

  it("replaces the list of the same group", async () => {
    const factory = new IDBFactory();
    await saveList(factory, "legs", { items: [SQUAT], savedAt: 1000 });
    await saveList(factory, "legs", { items: [LUNGE], savedAt: 2000 });
    expect(await readList(factory, "legs")).toEqual({ items: [LUNGE], savedAt: 2000 });
  });

  it("fails instead of waiting when an old connection blocks the upgrade", async () => {
    const factory = new IDBFactory();
    const old = await openVersion1(factory);
    await expect(readList(factory, "legs")).rejects.toThrow("blocked");
    old.close();
  });

  it("upgrades a version 1 database without losing its data", async () => {
    const factory = new IDBFactory();
    const old = await openVersion1(factory);
    const tx = old.transaction(LISTS_STORE, "readwrite");
    tx.objectStore(LISTS_STORE).put({ group: "legs", items: [SQUAT], savedAt: 1000 });
    await transactionDone(tx);
    old.close();

    expect(await readList(factory, "legs")).toEqual({ items: [SQUAT], savedAt: 1000 });
    expect(await readExercise(factory, "e_1")).toBeUndefined();
  });
});
