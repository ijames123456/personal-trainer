// The device side of the training sync. Every write re-checks, inside its own
// transaction, that the account may still sync and that nobody is training: a
// check made before a request is old by the time the answer arrives.
import {
  DELETED_PROGRAMS_STORE,
  PROGRAMS_STORE,
  requestResult,
  SYNC_STORE,
  transactionDone,
  WORKOUTS_STORE,
  withDb,
} from "../storage/db";
import { queueOf } from "../storage/queue";
import { parseProgramRecord, parseWorkoutRecord } from "../workouts/records";
import type { DeletedProgram, Program, Workout } from "../workouts/types";
import { OWNER_KEY, parseLink } from "./owner";
import { isFinished, type FinishedWorkout, type RemoteProgram } from "./trainingWire";

/** `blocked`: the account may not sync any more. `busy`: a workout is in progress. */
export type WriteResult = "ok" | "blocked" | "busy";

/** What a sync reads from the device. */
export interface TrainingSnapshot {
  inProgress: boolean;
  /** Oldest first. */
  finished: FinishedWorkout[];
  /** Every stored workout ID, also of records this version cannot read. */
  workoutIds: string[];
  programs: Program[];
  tombstones: DeletedProgram[];
}

/** The device, so a test can use a fake. */
export interface TrainingStore {
  /** @param userId - the account. @returns true while it may still be sent training data. */
  allowed(userId: string): Promise<boolean>;
  /** @returns the workouts, programs and tombstones of the device. */
  snapshot(): Promise<TrainingSnapshot>;
  /** @param userId - the account. @param list - downloaded. @returns how many were new; none overwrites. */
  addWorkouts(userId: string, list: readonly FinishedWorkout[]): Promise<{ result: WriteResult; added: number }>;
  /** @param userId - the account. @param remote - the server's copy. @returns whether the device changed. */
  applyProgram(userId: string, remote: RemoteProgram): Promise<{ result: WriteResult; changed: boolean }>;
}

/**
 * @param db - the open database.
 * @param name - the object store.
 * @returns every record of it.
 */
function all(db: IDBDatabase, name: string): Promise<unknown[]> {
  return requestResult<unknown[]>(db.transaction(name).objectStore(name).getAll());
}

/**
 * @param tx - a transaction over the workouts store.
 * @returns the newest readable workout by start time, or undefined. The screen
 *   takes the same one for the workout in progress.
 */
async function newestWorkout(tx: IDBTransaction): Promise<Workout | undefined> {
  const request = tx.objectStore(WORKOUTS_STORE).index("startedAt").openCursor(null, "prev");
  let cursor = await requestResult(request);
  while (cursor !== null) {
    const workout = parseWorkoutRecord(cursor.value);
    if (workout !== undefined) return workout;
    cursor.continue();
    cursor = await requestResult(request);
  }
  return undefined;
}

/**
 * @param record - the stored owner.
 * @param userId - the account.
 * @returns true when that account agreed to the training sync.
 */
function mayTrain(record: unknown, userId: string): boolean {
  const link = parseLink(record);
  return link?.userId === userId && link.training;
}

/**
 * @param value - a stored tombstone.
 * @returns it, or undefined.
 */
function parseTombstone(value: unknown): DeletedProgram | undefined {
  const { id, updatedAt } = (value ?? {}) as Partial<DeletedProgram>;
  return typeof id === "string" && typeof updatedAt === "number" ? { id, updatedAt } : undefined;
}

/**
 * @param db - the open database.
 * @returns everything a sync starts from.
 */
async function readSnapshot(db: IDBDatabase): Promise<TrainingSnapshot> {
  const [workoutRecords, programRecords, tombstoneRecords, ids] = await Promise.all([
    all(db, WORKOUTS_STORE),
    all(db, PROGRAMS_STORE),
    all(db, DELETED_PROGRAMS_STORE),
    requestResult(db.transaction(WORKOUTS_STORE).objectStore(WORKOUTS_STORE).getAllKeys()),
  ]);
  const workouts = workoutRecords
    .map(parseWorkoutRecord)
    .filter((workout) => workout !== undefined)
    .sort((a, b) => a.startedAt - b.startedAt);
  return {
    // Only the newest, as the screen and `guarded` see it: an older unfinished
    // one (two tabs) must not block the sync for ever.
    inProgress: workouts.at(-1)?.finishedAt === null,
    finished: workouts.filter(isFinished),
    workoutIds: ids.filter((id) => typeof id === "string"),
    programs: programRecords.map(parseProgramRecord).filter((program) => program !== undefined),
    tombstones: tombstoneRecords.map(parseTombstone).filter((tombstone) => tombstone !== undefined),
  };
}

/**
 * Opens one transaction over everything a download may touch, and runs `work`
 * only when this account may still write.
 * @param db - the open database.
 * @param userId - the account.
 * @param work - the writes; it may only await requests of this transaction.
 * @returns why nothing was written, or what `work` returned.
 */
async function guarded<T>(
  db: IDBDatabase,
  userId: string,
  work: (tx: IDBTransaction) => Promise<T>,
): Promise<{ result: WriteResult; value?: T }> {
  const tx = db.transaction([SYNC_STORE, WORKOUTS_STORE, PROGRAMS_STORE, DELETED_PROGRAMS_STORE], "readwrite");
  const done = transactionDone(tx);
  const record = await requestResult<unknown>(tx.objectStore(SYNC_STORE).get(OWNER_KEY));
  if (!mayTrain(record, userId)) {
    await done;
    return { result: "blocked" };
  }
  const newest = await newestWorkout(tx);
  if (newest?.finishedAt === null) {
    await done;
    return { result: "busy" };
  }
  const value = await work(tx);
  await done;
  return { result: "ok", value };
}

/**
 * @param store - the workouts store of a transaction.
 * @param workout - a downloaded workout.
 * @returns 1 when it was added, 0 when the ID was there.
 */
async function addAbsent(store: IDBObjectStore, workout: FinishedWorkout): Promise<number> {
  const found = await requestResult(store.getKey(workout.id));
  if (found !== undefined) return 0;
  store.put(workout);
  return 1;
}

/**
 * @param tx - the guarded transaction.
 * @param list - downloaded workouts.
 * @returns how many were new.
 */
async function addAll(tx: IDBTransaction, list: readonly FinishedWorkout[]): Promise<number> {
  const store = tx.objectStore(WORKOUTS_STORE);
  let added = 0;
  for (const workout of list) added += await addAbsent(store, workout);
  return added;
}

/**
 * Compare-and-set: the server's copy is written only when the device's is not
 * newer, so an edit made during the sync survives.
 * @param tx - the guarded transaction.
 * @param remote - the server's copy.
 * @returns true when the device changed.
 */
async function apply(tx: IDBTransaction, remote: RemoteProgram): Promise<boolean> {
  const id = remote.kind === "live" ? remote.program.id : remote.id;
  const updatedAt = remote.kind === "live" ? remote.program.updatedAt : remote.updatedAt;
  const programs = tx.objectStore(PROGRAMS_STORE);
  const tombstones = tx.objectStore(DELETED_PROGRAMS_STORE);
  const [program, tombstone] = await Promise.all([
    requestResult<unknown>(programs.get(id)),
    requestResult<unknown>(tombstones.get(id)),
  ]);
  const current = parseProgramRecord(program);
  const localTime = Math.max(current?.updatedAt ?? 0, parseTombstone(tombstone)?.updatedAt ?? 0);
  if (updatedAt < localTime) return false;
  // The server keeps its own tombstone, so ours is not needed any more.
  tombstones.delete(id);
  if (remote.kind === "deleted") {
    programs.delete(id);
    return program !== undefined;
  }
  programs.put(remote.program);
  return JSON.stringify(current) !== JSON.stringify(remote.program);
}

/**
 * @param factory - `indexedDB` in the browser; a fake one in tests.
 * @returns the store kept in IndexedDB. It shares the queue of the other stores.
 */
export function indexedDbTrainingStore(factory: IDBFactory): TrainingStore {
  const queue = queueOf(factory);
  const run = <T>(work: (db: IDBDatabase) => Promise<T>) => queue(() => withDb(factory, work));
  return {
    allowed: (userId) =>
      run(async (db) => {
        const store = db.transaction(SYNC_STORE).objectStore(SYNC_STORE);
        return mayTrain(await requestResult<unknown>(store.get(OWNER_KEY)), userId);
      }),
    snapshot: () => run(readSnapshot),
    addWorkouts: (userId, list) =>
      run(async (db) => {
        const { result, value } = await guarded(db, userId, (tx) => addAll(tx, list));
        return { result, added: value ?? 0 };
      }),
    applyProgram: (userId, remote) =>
      run(async (db) => {
        const { result, value } = await guarded(db, userId, (tx) => apply(tx, remote));
        return { result, changed: value ?? false };
      }),
  };
}
