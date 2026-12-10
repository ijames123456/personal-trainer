// The device copy of workouts and programs. Personal data: never log it.
// IndexedDB is not encrypted by the app.
import { PROGRAMS_STORE, requestResult, transactionDone, WORKOUTS_STORE, withDb } from "../storage/db";
import { createQueue, type Queue } from "./queue";
import { parseProgramRecord, parseWorkoutRecord } from "./records";
import type { Program, Workout, WorkSet } from "./types";

/** Storage of workouts and programs, so tests can use a fake. */
export interface WorkoutStore {
  /** @param limit - how many. @returns the newest workouts first, the one in progress included. */
  recent(limit: number): Promise<Workout[]>;
  /** @param exerciseId - the exercise. @returns its sets in the newest finished workout that has it. */
  lastSets(exerciseId: string): Promise<WorkSet[] | undefined>;
  /** @param workout - adds or replaces by ID. @returns when it is stored. */
  saveWorkout(workout: Workout): Promise<void>;
  /** @param id - the workout. @returns when it is gone. */
  deleteWorkout(id: string): Promise<void>;
  /** @returns every program, sorted by name. */
  programs(): Promise<Program[]>;
  /** @param program - adds or replaces by ID. @returns when it is stored. */
  saveProgram(program: Program): Promise<void>;
  /** @param id - the program. @returns when it is gone. */
  deleteProgram(id: string): Promise<void>;
}

// One queue per database, shared by every store object: a screen that mounts
// again must not read before the writes of the previous one are done.
const queues = new WeakMap<IDBFactory, Queue>();

/**
 * @param factory - the IndexedDB factory.
 * @returns its queue.
 */
function queueOf(factory: IDBFactory): Queue {
  const queue = queues.get(factory) ?? createQueue();
  queues.set(factory, queue);
  return queue;
}

/**
 * Walks the workouts newest first until `visit` says stop.
 * @param db - the open database.
 * @param visit - gets each readable workout; returns true to stop.
 * @returns when the walk is over.
 */
function walkNewest(db: IDBDatabase, visit: (workout: Workout) => boolean): Promise<void> {
  const index = db.transaction(WORKOUTS_STORE).objectStore(WORKOUTS_STORE).index("startedAt");
  const request = index.openCursor(null, "prev");
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor === null) {
        resolve();
        return;
      }
      const workout = parseWorkoutRecord(cursor.value);
      if (workout !== undefined && visit(workout)) resolve();
      else cursor.continue();
    };
    request.onerror = () => {
      reject(request.error ?? new Error("IndexedDB cursor failed"));
    };
  });
}

/**
 * @param db - the open database.
 * @param limit - how many.
 * @returns the newest workouts.
 */
async function readRecent(db: IDBDatabase, limit: number): Promise<Workout[]> {
  const found: Workout[] = [];
  await walkNewest(db, (workout) => found.push(workout) >= limit);
  return found;
}

/**
 * @param workout - a stored workout.
 * @param exerciseId - the exercise.
 * @returns the sets of that exercise; empty for a workout still in progress.
 */
function finishedSets(workout: Workout, exerciseId: string): WorkSet[] {
  if (workout.finishedAt === null) return [];
  return workout.entries.filter((entry) => entry.exerciseId === exerciseId).flatMap((entry) => entry.sets);
}

/**
 * @param db - the open database.
 * @param exerciseId - the exercise.
 * @returns the sets of last time, or undefined when never done.
 */
async function readLastSets(db: IDBDatabase, exerciseId: string): Promise<WorkSet[] | undefined> {
  let last: WorkSet[] | undefined;
  await walkNewest(db, (workout) => {
    const sets = finishedSets(workout, exerciseId);
    if (sets.length > 0) last = sets;
    return last !== undefined;
  });
  return last;
}

/**
 * @param db - the open database.
 * @returns the readable programs by name.
 */
async function readPrograms(db: IDBDatabase): Promise<Program[]> {
  const store = db.transaction(PROGRAMS_STORE).objectStore(PROGRAMS_STORE);
  const records = await requestResult<unknown[]>(store.getAll());
  const programs = records.map(parseProgramRecord).filter((program) => program !== undefined);
  return programs.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Runs one write on one store and waits for the commit.
 * @param db - the open database.
 * @param name - the object store.
 * @param work - the request to make.
 * @returns when the transaction is committed.
 */
function write(db: IDBDatabase, name: string, work: (store: IDBObjectStore) => void): Promise<void> {
  const tx = db.transaction(name, "readwrite");
  work(tx.objectStore(name));
  return transactionDone(tx);
}

/**
 * @param factory - `indexedDB` in the browser; a fake one in tests.
 * @returns the store kept in IndexedDB.
 */
export function indexedDbWorkoutStore(factory: IDBFactory): WorkoutStore {
  const queue = queueOf(factory);
  const run = <T>(work: (db: IDBDatabase) => Promise<T>) => queue(() => withDb(factory, work));
  return {
    recent: (limit) => run((db) => readRecent(db, limit)),
    lastSets: (exerciseId) => run((db) => readLastSets(db, exerciseId)),
    saveWorkout: (workout) =>
      run((db) =>
        write(db, WORKOUTS_STORE, (store) => {
          store.put(workout);
        }),
      ),
    deleteWorkout: (id) =>
      run((db) =>
        write(db, WORKOUTS_STORE, (store) => {
          store.delete(id);
        }),
      ),
    programs: () => run(readPrograms),
    saveProgram: (program) =>
      run((db) =>
        write(db, PROGRAMS_STORE, (store) => {
          store.put(program);
        }),
      ),
    deleteProgram: (id) =>
      run((db) =>
        write(db, PROGRAMS_STORE, (store) => {
          store.delete(id);
        }),
      ),
  };
}
