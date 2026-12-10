// Network first: ask the API, keep a copy, and use the copy only when the API
// cannot be reached. `navigator.onLine` is not used: it says "online" on a
// Wi-Fi that has no internet, while a failed fetch is the real answer.
import { getExercise, listExercises } from "./api";
import { readExercise, readList, saveList, type SavedList } from "./savedLists";
import type { ApiError, Exercise, MuscleGroup } from "./types";

/** Where lists are kept. Tests pass a fake. */
export interface ListStore {
  save: (group: MuscleGroup, list: SavedList) => Promise<void>;
  read: (group: MuscleGroup) => Promise<SavedList | undefined>;
  find: (id: string) => Promise<Exercise | undefined>;
}

/** Everything the loaders use from outside. */
export interface Deps {
  fetchList: typeof listExercises;
  fetchOne: typeof getExercise;
  store: ListStore;
  now: () => number;
}

/** A list answer; `savedAt` is set only when it is the device copy. */
export type ListLoad = { ok: true; data: Exercise[]; savedAt?: number } | { ok: false; error: ApiError };

/** A single answer; `saved` is true only when it is the device copy. */
export type ExerciseLoad = { ok: true; data: Exercise; saved?: boolean } | { ok: false; error: ApiError };

// `async` matters: where IndexedDB is missing, the error becomes a rejected
// promise that the loaders below handle.
const DEFAULT_DEPS: Deps = {
  fetchList: listExercises,
  fetchOne: getExercise,
  store: {
    save: async (group, list) => saveList(indexedDB, group, list),
    read: async (group) => readList(indexedDB, group),
    find: async (id) => readExercise(indexedDB, id),
  },
  now: Date.now,
};

/**
 * Used where a storage failure must not break the page: the copy is a bonus.
 * @returns nothing.
 */
function ignore(): undefined {
  return undefined;
}

/**
 * Loads one group's list, from the API or else from the device.
 * @param group - the muscle group.
 * @param signal - cancels the request.
 * @param deps - outside world; tests replace it.
 * @returns the list, or the API's error when there is no copy either.
 */
export async function loadList(group: MuscleGroup, signal?: AbortSignal, deps: Deps = DEFAULT_DEPS): Promise<ListLoad> {
  const result = await deps.fetchList(group, signal);
  if (result.ok) {
    // Not awaited: showing the list must not wait for the disk.
    deps.store.save(group, { items: result.data, savedAt: deps.now() }).catch(ignore);
    return result;
  }
  // Any other error is a real answer from the server and must be shown.
  if (result.error.code !== "network") return result;
  const saved = await deps.store.read(group).catch(ignore);
  return saved === undefined ? result : { ok: true, data: saved.items, savedAt: saved.savedAt };
}

/**
 * Loads one exercise, from the API or else from the device.
 * @param id - the exercise ID.
 * @param deps - outside world; tests replace it.
 * @returns the exercise, or the API's error when there is no copy either.
 */
export async function loadExercise(id: string, deps: Deps = DEFAULT_DEPS): Promise<ExerciseLoad> {
  const result = await deps.fetchOne(id);
  if (result.ok || result.error.code !== "network") return result;
  const saved = await deps.store.find(id).catch(ignore);
  return saved === undefined ? result : { ok: true, data: saved, saved: true };
}
