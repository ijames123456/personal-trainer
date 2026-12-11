// Remembers which account the data on this device belongs to, and what the user
// agreed to send to it. It is written only after the user agreed, and "Delete
// my data" clears it.
import { isRecord } from "../api/client";
import { requestResult, SYNC_STORE, transactionDone, withDb } from "../storage/db";

export const OWNER_KEY = "owner";

/** The two consents are separate: either can be given without the other. */
export type Consent = "profile" | "training";

/** The account of this device and its consents. */
export interface Link {
  userId: string;
  profile: boolean;
  training: boolean;
}

/** Storage of the owner, so a test can use a fake. */
export interface OwnerStore {
  /** @returns the account of this device, or undefined. */
  read(): Promise<Link | undefined>;
  /** @param userId - the account. @param consent - what it agreed to. @returns when stored. */
  agree(userId: string, consent: Consent): Promise<void>;
  /** @param consent - what to take back; the account stays the owner. @returns when stored. */
  withdraw(consent: Consent): Promise<void>;
}

/**
 * @param record - the stored value.
 * @returns the link, or undefined. A record of lesson 12a has only the user ID
 *   and meant the profile.
 */
export function parseLink(record: unknown): Link | undefined {
  if (!isRecord(record) || typeof record["userId"] !== "string") return undefined;
  const profile = typeof record["profile"] === "boolean" ? record["profile"] : true;
  return { userId: record["userId"], profile, training: record["training"] === true };
}

/**
 * Reads and writes the record in one transaction.
 * @param factory - the IndexedDB factory.
 * @param change - makes the new record; undefined writes nothing.
 * @returns when committed.
 */
function update(factory: IDBFactory, change: (link: Link | undefined) => Link | undefined): Promise<void> {
  return withDb(factory, async (db) => {
    const tx = db.transaction(SYNC_STORE, "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore(SYNC_STORE);
    const next = change(parseLink(await requestResult<unknown>(store.get(OWNER_KEY))));
    if (next !== undefined) store.put(next, OWNER_KEY);
    await done;
  });
}

/**
 * @param userId - the account that agrees.
 * @param consent - what to.
 * @param link - the record so far.
 * @returns the new record, or undefined when another account owns the device.
 */
function agreed(userId: string, consent: Consent, link: Link | undefined): Link | undefined {
  if (link !== undefined && link.userId !== userId) return undefined;
  return { ...(link ?? { userId, profile: false, training: false }), [consent]: true };
}

/**
 * @param factory - `indexedDB` in the browser; a fake one in tests.
 * @returns the owner kept in IndexedDB.
 */
export function indexedDbOwnerStore(factory: IDBFactory): OwnerStore {
  return {
    read: () =>
      withDb(factory, async (db) =>
        parseLink(await requestResult<unknown>(db.transaction(SYNC_STORE).objectStore(SYNC_STORE).get(OWNER_KEY))),
      ),
    agree: (userId, consent) => update(factory, (link) => agreed(userId, consent, link)),
    withdraw: (consent) => update(factory, (link) => (link === undefined ? undefined : { ...link, [consent]: false })),
  };
}
