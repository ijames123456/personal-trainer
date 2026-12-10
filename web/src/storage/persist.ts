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
