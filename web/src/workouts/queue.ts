/** Runs tasks one after another, in the order they were given. */
export type Queue = <T>(task: () => Promise<T>) => Promise<T>;

/**
 * Each storage call opens its own connection, so nothing promises that an older
 * `put` commits before a newer one. Chaining them does.
 * @returns a queue; a failed task does not stop the later ones.
 */
export function createQueue(): Queue {
  let tail: Promise<unknown> = Promise.resolve();
  return (task) => {
    const result = tail.then(task);
    tail = result.catch(() => undefined);
    return result;
  };
}
