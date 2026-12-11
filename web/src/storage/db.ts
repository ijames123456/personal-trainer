// IndexedDB is the browser's database. Its API is older than promises: every
// call returns a request that fires events, so we wrap it once here.

export const DB_NAME = "personal-trainer";
export const DB_VERSION = 7;
export const LISTS_STORE = "exercise_lists";
export const EXERCISES_STORE = "exercises";
/** Health data: the onboarding draft and the saved profile. */
export const PROFILE_STORE = "profile";
/** Health data: imported InBody scans, one per measuring time. */
export const MEASUREMENTS_STORE = "inbody_measurements";
/** Personal data: logged workouts, indexed by start time. */
export const WORKOUTS_STORE = "workouts";
/** Personal data: training programs. */
export const PROGRAMS_STORE = "programs";
/** Which account the data of this device belongs to. */
export const SYNC_STORE = "sync_meta";
/** Personal data: programs deleted here that the account may still hold. */
export const DELETED_PROGRAMS_STORE = "deleted_programs";

/**
 * Turns an IndexedDB request into a promise.
 * @param request - a request such as `store.get(key)`.
 * @returns the request's result.
 */
export function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error("IndexedDB request failed"));
    };
  });
}

/**
 * Waits until a transaction is committed. A successful `put` is not yet saved:
 * only `complete` says the data is stored.
 * A transaction commits by itself as soon as it has no pending request, so
 * never `await` anything else (such as fetch) while using one.
 * @param tx - the transaction.
 * @returns a promise that resolves on commit and rejects on abort.
 */
export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => {
      resolve();
    };
    tx.onabort = () => {
      reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    };
  });
}

/**
 * Creates the stores that are missing. Like the SQL migrations of lesson 3,
 * steps are forward-only: never change an old step, add a new one.
 * @param db - the database being upgraded.
 * @param oldVersion - version on this device before the upgrade; 0 for none.
 */
function upgrade(db: IDBDatabase, oldVersion: number) {
  if (oldVersion < 1) db.createObjectStore(LISTS_STORE, { keyPath: "group" });
  if (oldVersion < 2) db.createObjectStore(EXERCISES_STORE, { keyPath: "id" });
  // No keyPath: there are only two records, written under fixed keys.
  if (oldVersion < 3) db.createObjectStore(PROFILE_STORE);
  if (oldVersion < 4) db.createObjectStore(MEASUREMENTS_STORE, { keyPath: "measuredAt" });
  if (oldVersion < 5) {
    // An index can be created only here, during an upgrade.
    db.createObjectStore(WORKOUTS_STORE, { keyPath: "id" }).createIndex("startedAt", "startedAt");
    db.createObjectStore(PROGRAMS_STORE, { keyPath: "id" });
  }
  // No keyPath: there is one record, under a fixed key.
  if (oldVersion < 6) db.createObjectStore(SYNC_STORE);
  if (oldVersion < 7) db.createObjectStore(DELETED_PROGRAMS_STORE, { keyPath: "id" });
}

/**
 * Opens the app database and upgrades it when needed.
 * An upgrade is blocked while another tab holds the old version open. That is
 * reported as an error, because waiting would leave the page empty with no
 * message.
 * @param factory - `indexedDB` in the browser; a fake one in tests.
 * @returns the open database. The caller closes it.
 */
export function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  const request = factory.open(DB_NAME, DB_VERSION);
  request.onupgradeneeded = (event) => {
    upgrade(request.result, event.oldVersion);
  };
  const blocked = new Promise<never>((_resolve, reject) => {
    request.onblocked = () => {
      // The open still succeeds once the other tab closes. Nobody will use
      // that connection, so close it then.
      request.onsuccess = () => {
        request.result.close();
      };
      reject(new Error("IndexedDB upgrade blocked by another tab"));
    };
  });
  const opened = requestResult(request).then(closeOnUpgrade);
  return Promise.race([opened, blocked]);
}

/**
 * Makes a connection step aside when a newer version of the app wants to
 * upgrade the database.
 * @param db - the new connection.
 * @returns the same connection.
 */
function closeOnUpgrade(db: IDBDatabase): IDBDatabase {
  db.onversionchange = () => {
    db.close();
  };
  return db;
}

/**
 * Runs `work` on an open database and always closes it afterwards.
 * @param factory - the IndexedDB factory.
 * @param work - what to do with the database.
 * @returns what `work` returned.
 */
export async function withDb<T>(factory: IDBFactory, work: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await openDb(factory);
  try {
    return await work(db);
  } finally {
    db.close();
  }
}
