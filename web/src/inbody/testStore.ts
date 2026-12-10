import type { MeasurementStore } from "./store";
import type { Measurement } from "./types";

/**
 * A device in memory, for tests of the screen.
 * @returns a store that starts empty.
 */
export function memoryStore(): MeasurementStore {
  const byTime = new Map<number, Measurement>();
  return {
    readAll: () => Promise.resolve([...byTime.values()].sort((a, b) => a.measuredAt - b.measuredAt)),
    saveAll: (list) => {
      for (const scan of list) byTime.set(scan.measuredAt, scan);
      return Promise.resolve();
    },
  };
}
