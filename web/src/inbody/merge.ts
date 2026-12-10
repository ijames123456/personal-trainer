// Decides what an import would change, before anything is written. Pure
// functions: the same input always gives the same plan.
import type { Measurement } from "./types";

/** Two rows of one file with the same time and different values. */
export interface Conflict {
  row: number;
  firstRow: number;
}

export interface ImportPlan {
  /** New and changed scans; an unchanged one is never written again. */
  toSave: Measurement[];
  added: number;
  unchanged: number;
  /** Measuring times of stored scans that the file would replace. */
  changed: number[];
  conflicts: Conflict[];
}

/** A scan and the file row it came from. */
interface Row {
  row: number;
  measurement: Measurement;
}

/**
 * Compares two value maps. Key order does not matter, and `null` (a `-` cell)
 * differs from a missing key (no such column).
 * @param a - one map.
 * @param b - the other map.
 * @returns true when both have the same keys and values.
 */
function sameValues(a: Readonly<Record<string, number | null>>, b: Readonly<Record<string, number | null>>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && a[key] === b[key]);
}

/**
 * @param a - one scan.
 * @param b - another scan of the same time.
 * @returns true when all their values are equal.
 */
export function sameMeasurement(a: Measurement, b: Measurement): boolean {
  return sameValues(a.values, b.values) && sameValues(a.extra, b.extra);
}

/**
 * Keeps one row per measuring time and notes rows that contradict it.
 * @param incoming - the scans in file order; index 0 is row 2.
 * @returns the first row of every time, and the conflicts.
 */
function collapse(incoming: readonly Measurement[]): { unique: Row[]; conflicts: Conflict[] } {
  const byTime = new Map<number, Row>();
  const conflicts: Conflict[] = [];
  for (const [index, measurement] of incoming.entries()) {
    const row = index + 2;
    const first = byTime.get(measurement.measuredAt);
    if (first === undefined) byTime.set(measurement.measuredAt, { row, measurement });
    else if (!sameMeasurement(first.measurement, measurement)) conflicts.push({ row, firstRow: first.row });
  }
  return { unique: [...byTime.values()], conflicts };
}

/**
 * Compares a file with what the device holds.
 * @param incoming - the scans of the file, in file order.
 * @param stored - the scans on the device.
 * @returns what to write and what to tell the user.
 */
export function planImport(incoming: readonly Measurement[], stored: readonly Measurement[]): ImportPlan {
  const storedByTime = new Map(stored.map((measurement) => [measurement.measuredAt, measurement]));
  const { unique, conflicts } = collapse(incoming);
  const plan: ImportPlan = { toSave: [], added: 0, unchanged: 0, changed: [], conflicts };
  for (const { measurement } of unique) {
    const old = storedByTime.get(measurement.measuredAt);
    if (old !== undefined && sameMeasurement(old, measurement)) {
      plan.unchanged += 1;
      continue;
    }
    if (old === undefined) plan.added += 1;
    else plan.changed.push(measurement.measuredAt);
    plan.toSave.push(measurement);
  }
  return plan;
}
