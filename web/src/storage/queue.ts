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

// One queue per database, shared by every store object: a screen that mounts
// again must not read before the writes of the previous one are done, and
// "delete my data" must not run before a write that is still waiting.
const queues = new WeakMap<IDBFactory, Queue>();

/**
 * @param factory - the IndexedDB factory.
 * @returns its queue.
 */
export function queueOf(factory: IDBFactory): Queue {
  const queue = queues.get(factory) ?? createQueue();
  queues.set(factory, queue);
  return queue;
}
