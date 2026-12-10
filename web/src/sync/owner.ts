// Remembers which account the data on this device belongs to. It is written
// only after the user agreed, and "Delete my data" clears it.
import { isRecord } from "../api/client";
import { requestResult, SYNC_STORE, transactionDone, withDb } from "../storage/db";

const OWNER_KEY = "owner";

/** Storage of the owner, so a test can use a fake. */
export interface OwnerStore {
  /** @returns the user ID that may sync this device, or undefined. */
  read(): Promise<string | undefined>;
  /** @param userId - the account that agreed to keep the profile. @returns when stored. */
  write(userId: string): Promise<void>;
}

/**
 * @param factory - `indexedDB` in the browser; a fake one in tests.
 * @returns the owner kept in IndexedDB.
 */
export function indexedDbOwnerStore(factory: IDBFactory): OwnerStore {
  return {
    read: () =>
      withDb(factory, async (db) => {
        const record = await requestResult<unknown>(db.transaction(SYNC_STORE).objectStore(SYNC_STORE).get(OWNER_KEY));
        return isRecord(record) && typeof record["userId"] === "string" ? record["userId"] : undefined;
      }),
    write: (userId) =>
      withDb(factory, (db) => {
        const tx = db.transaction(SYNC_STORE, "readwrite");
        tx.objectStore(SYNC_STORE).put({ userId }, OWNER_KEY);
        return transactionDone(tx);
      }),
  };
}
