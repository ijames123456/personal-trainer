/**
 * Asks the browser not to delete our data when the device runs low on space.
 * Best effort: the browser may refuse, and the app works either way.
 * @param storage - `navigator.storage`; undefined on an insecure origin.
 */
export function requestPersistence(storage: StorageManager | undefined) {
  storage?.persist().catch(() => {
    // Nothing to do: a refusal only means the data can be evicted.
  });
}

/** Whether the browser promised to keep our data; `unknown` when it cannot say. */
export type Persistence = "persisted" | "not_persisted" | "unknown";

/**
 * Reads the answer without asking for it again.
 * @param storage - `navigator.storage`; undefined on an insecure origin.
 * @returns the state; `unknown` when the browser lacks the API or it fails.
 */
export async function readPersistence(storage: StorageManager | undefined): Promise<Persistence> {
  try {
    if (storage === undefined) return "unknown";
    return (await storage.persisted()) ? "persisted" : "not_persisted";
  } catch {
    // An old browser without persisted() throws; that is also "cannot say".
    return "unknown";
  }
}
