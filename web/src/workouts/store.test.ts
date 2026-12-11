// @vitest-environment node
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { readAllExercises, saveList } from "../exercises/savedLists";
import { indexedDbProfileStore } from "../profile/store";
import {
  DB_NAME,
  EXERCISES_STORE,
  LISTS_STORE,
  MEASUREMENTS_STORE,
  PROFILE_STORE,
  requestResult,
  transactionDone,
  withDb,
  WORKOUTS_STORE,
} from "../storage/db";
import { queueOf } from "../storage/queue";
import { indexedDbWorkoutStore } from "./store";
import type { Program, Workout } from "./types";

const SETS = [{ reps: 8, weightKg: 60, loggedAt: 1 }];

/**
 * @param startedAt - also names the workout.
 * @param finished - false for one in progress.
 * @returns a workout with one set of exercise `e_1`.
 */
function workoutAt(startedAt: number, finished = true): Workout {
  return {
    id: `w_${String(startedAt)}`,
    startedAt,
    finishedAt: finished ? startedAt + 1 : null,
    entries: [{ key: "k_1", exerciseId: "e_1", exerciseName: "Squat", sets: SETS }],
  };
}

const PROGRAM: Program = {
  id: "p_1",
  name: "A",
  updatedAt: 1,
  items: [{ key: "k_1", exerciseId: "e_1", exerciseName: "Squat", target: { sets: 3, repsMin: 5, repsMax: 8 } }],
};

/**
 * Creates the database as version 4 of the app did, with one scan.
 * @param factory - the IndexedDB factory.
 * @returns when the database is closed again.
 */
async function seedVersion4(factory: IDBFactory): Promise<void> {
  const request = factory.open(DB_NAME, 4);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(LISTS_STORE, { keyPath: "group" });
    request.result.createObjectStore(EXERCISES_STORE, { keyPath: "id" });
    request.result.createObjectStore(PROFILE_STORE);
    request.result.createObjectStore(MEASUREMENTS_STORE, { keyPath: "measuredAt" });
  };
  const db = await requestResult(request);
  const tx = db.transaction(MEASUREMENTS_STORE, "readwrite");
  tx.objectStore(MEASUREMENTS_STORE).put({ measuredAt: 1, values: {}, extra: {} });
  await transactionDone(tx);
  db.close();
}

describe("workout store", () => {
  it("upgrades a version 4 database without losing the scans", async () => {
    const factory = new IDBFactory();
    await seedVersion4(factory);
    await indexedDbWorkoutStore(factory).saveWorkout(workoutAt(10));
    const scans = await withDb(factory, (db) =>
      requestResult(db.transaction(MEASUREMENTS_STORE).objectStore(MEASUREMENTS_STORE).count()),
    );
    expect(scans).toBe(1);
  });

  it("reads newest first, up to the limit", async () => {
    const store = indexedDbWorkoutStore(new IDBFactory());
    for (const time of [20, 10, 30]) await store.saveWorkout(workoutAt(time));
    expect((await store.recent(2)).map((workout) => workout.startedAt)).toEqual([30, 20]);
    await store.deleteWorkout("w_30");
    expect((await store.recent(5)).map((workout) => workout.startedAt)).toEqual([20, 10]);
  });

  it("keeps the last of two quick writes of one workout", async () => {
    const store = indexedDbWorkoutStore(new IDBFactory());
    const first = store.saveWorkout(workoutAt(10, false));
    const second = store.saveWorkout(workoutAt(10));
    await Promise.all([first, second]);
    expect((await store.recent(1))[0]?.finishedAt).toBe(11);
  });

  it("finds the sets of the newest finished workout", async () => {
    const store = indexedDbWorkoutStore(new IDBFactory());
    const newer = workoutAt(20);
    const sets = [{ reps: 5, weightKg: 70, loggedAt: 2 }];
    await store.saveWorkout(workoutAt(10));
    await store.saveWorkout({ ...newer, entries: newer.entries.map((entry) => ({ ...entry, sets })) });
    await store.saveWorkout(workoutAt(30, false));
    expect(await store.lastSets("e_1")).toEqual(sets);
    expect(await store.lastSets("e_other")).toBeUndefined();
  });

  it("skips a record with a wrong shape", async () => {
    const factory = new IDBFactory();
    const store = indexedDbWorkoutStore(factory);
    await store.saveWorkout(workoutAt(10));
    await withDb(factory, (db) => {
      const tx = db.transaction(WORKOUTS_STORE, "readwrite");
      tx.objectStore(WORKOUTS_STORE).put({ id: "w_bad", startedAt: 99, finishedAt: null, entries: [{}] });
      return transactionDone(tx);
    });
    expect((await store.recent(5)).map((workout) => workout.id)).toEqual(["w_10"]);
  });

  it("keeps programs", async () => {
    const store = indexedDbWorkoutStore(new IDBFactory());
    await store.saveProgram(PROGRAM);
    await store.saveProgram({ ...PROGRAM, id: "p_2", name: "0" });
    expect((await store.programs()).map((program) => program.name)).toEqual(["0", "A"]);
    await store.deleteProgram("p_2", 5);
    expect(await store.programs()).toEqual([PROGRAM]);
  });

  it("deletes after a write that was still waiting", async () => {
    const factory = new IDBFactory();
    const store = indexedDbWorkoutStore(factory);
    let release = () => {};
    const slow = queueOf(factory)(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const saved = store.saveWorkout(workoutAt(10));
    const deleted = indexedDbProfileStore(factory).deleteAll();
    await Promise.resolve();
    release();
    await Promise.all([slow, saved, deleted]);
    expect(await store.recent(5)).toEqual([]);
  });

  it("is emptied by delete my data, which keeps the exercise lists", async () => {
    const factory = new IDBFactory();
    const store = indexedDbWorkoutStore(factory);
    const items = [{ id: "e_1", name: "Squat", group: "legs" as const }];
    await saveList(factory, "legs", { items, savedAt: 1 });
    await store.saveWorkout(workoutAt(10));
    await store.saveProgram(PROGRAM);
    await indexedDbProfileStore(factory).deleteAll();
    expect(await store.recent(5)).toEqual([]);
    expect(await store.programs()).toEqual([]);
    expect(await readAllExercises(factory)).toEqual(items);
  });
});
