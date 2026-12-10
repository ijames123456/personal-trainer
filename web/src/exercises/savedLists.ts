// The device copy of what the API answered. Exercise names are not health data.
import { EXERCISES_STORE, LISTS_STORE, requestResult, transactionDone, withDb } from "../storage/db";
import { parseExercise, parseList } from "./api";
import type { Exercise, MuscleGroup } from "./types";

/** One group's list and when it was fetched (milliseconds since 1970). */
export interface SavedList {
  items: Exercise[];
  savedAt: number;
}

/**
 * Writes the list and each of its exercises in one transaction.
 * @param db - the open database.
 * @param group - the group of the list.
 * @param list - the items and their time.
 * @returns a promise that resolves on commit.
 */
function writeList(db: IDBDatabase, group: MuscleGroup, list: SavedList): Promise<void> {
  const tx = db.transaction([LISTS_STORE, EXERCISES_STORE], "readwrite");
  tx.objectStore(LISTS_STORE).put({ group, items: list.items, savedAt: list.savedAt });
  const exercises = tx.objectStore(EXERCISES_STORE);
  for (const item of list.items) exercises.put(item);
  return transactionDone(tx);
}

/**
 * Reads one record by key.
 * @param db - the open database.
 * @param store - the store name.
 * @param key - the record's key.
 * @returns the record as unknown, or undefined when there is none.
 */
function readRecord(db: IDBDatabase, store: string, key: string): Promise<unknown> {
  return requestResult<unknown>(db.transaction(store).objectStore(store).get(key));
}

/**
 * Replaces the saved list of a group.
 * @param factory - the IndexedDB factory.
 * @param group - the group of the list.
 * @param list - the items and their time.
 * @returns a promise that resolves when the data is stored.
 */
export function saveList(factory: IDBFactory, group: MuscleGroup, list: SavedList): Promise<void> {
  return withDb(factory, (db) => writeList(db, group, list));
}

/**
 * Checks a stored record. It was written by some version of this app, maybe an
 * old one, so it is as untrusted as a server answer.
 * @param record - the value read from IndexedDB.
 * @returns the SavedList, or undefined for a missing or wrong shape.
 */
function parseSavedList(record: unknown): SavedList | undefined {
  const items = parseList(record);
  if (items === undefined) return undefined;
  const { savedAt } = record as { savedAt?: unknown };
  // isFinite also refuses NaN, which would show as "Invalid Date".
  return typeof savedAt === "number" && Number.isFinite(savedAt) ? { items, savedAt } : undefined;
}

/**
 * Reads the saved list of a group.
 * @param factory - the IndexedDB factory.
 * @param group - the group.
 * @returns the list, or undefined when this group was never saved.
 */
export async function readList(factory: IDBFactory, group: MuscleGroup): Promise<SavedList | undefined> {
  return parseSavedList(await withDb(factory, (db) => readRecord(db, LISTS_STORE, group)));
}

/**
 * Reads one saved exercise.
 * @param factory - the IndexedDB factory.
 * @param id - the exercise ID.
 * @returns the exercise, or undefined when it was never saved.
 */
export async function readExercise(factory: IDBFactory, id: string): Promise<Exercise | undefined> {
  return parseExercise(await withDb(factory, (db) => readRecord(db, EXERCISES_STORE, id)));
}

/**
 * Reads every exercise ever saved on this device, for the workout's picker.
 * @param factory - the IndexedDB factory.
 * @returns the readable exercises, by name.
 */
export async function readAllExercises(factory: IDBFactory): Promise<Exercise[]> {
  const records = await withDb(factory, (db) =>
    requestResult<unknown[]>(db.transaction(EXERCISES_STORE).objectStore(EXERCISES_STORE).getAll()),
  );
  const exercises = records.map(parseExercise).filter((exercise) => exercise !== undefined);
  return exercises.sort((a, b) => a.name.localeCompare(b.name));
}
