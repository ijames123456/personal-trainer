// The imported scans on the device. Health data: never log it.
// IndexedDB is not encrypted by the app.
import { MEASUREMENTS_STORE, requestResult, transactionDone, withDb } from "../storage/db";
import { COLUMNS } from "./columns";
import type { ExtraValues, Measurement, NumberKey } from "./types";

/** Storage of the scans, so tests can use a fake. */
export interface MeasurementStore {
  /** @returns every stored scan, oldest first. */
  readAll(): Promise<Measurement[]>;
  /** @param list - adds or replaces by measuring time. @returns when all are stored. */
  saveAll(list: readonly Measurement[]): Promise<void>;
}

/**
 * @param value - anything read from storage.
 * @returns true for a plain object.
 */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * @param entry - one name and value.
 * @returns true when the value is `null` or a finite number.
 */
function isStoredValue(entry: [string, unknown]): entry is [string, number | null] {
  return entry[1] === null || Number.isFinite(entry[1]);
}

/**
 * @param value - a stored map of values.
 * @returns the map, or undefined for a wrong shape.
 */
function parseValues(value: unknown): ExtraValues | undefined {
  if (!isObject(value)) return undefined;
  const entries = Object.entries(value);
  return entries.every(isStoredValue) ? Object.fromEntries(entries) : undefined;
}

const NUMBER_KEYS: ReadonlySet<string> = new Set<NumberKey>(
  COLUMNS.flatMap((column) => (column.key === "measuredAt" ? [] : [column.key])),
);

/**
 * Checks a stored scan: an older or newer version of the app may have written it.
 * @param record - the value read from IndexedDB.
 * @returns the scan, or undefined for a wrong shape.
 */
export function parseMeasurementRecord(record: unknown): Measurement | undefined {
  if (!isObject(record)) return undefined;
  const measuredAt = record["measuredAt"];
  const values = parseValues(record["values"]);
  const extra = parseValues(record["extra"]);
  if (typeof measuredAt !== "number" || !Number.isFinite(measuredAt)) return undefined;
  if (values === undefined || extra === undefined) return undefined;
  const known = Object.entries(values).filter(([key]) => NUMBER_KEYS.has(key));
  return { measuredAt, values: Object.fromEntries(known), extra };
}

/**
 * @param db - the open database.
 * @returns the scans in key order, which is time order.
 */
async function readScans(db: IDBDatabase): Promise<Measurement[]> {
  const store = db.transaction(MEASUREMENTS_STORE).objectStore(MEASUREMENTS_STORE);
  const records = await requestResult<unknown[]>(store.getAll());
  return records.map(parseMeasurementRecord).filter((scan) => scan !== undefined);
}

/**
 * Queues one put per scan.
 * @param tx - a read-write transaction on the measurements.
 * @param list - the scans.
 */
function putAll(tx: IDBTransaction, list: readonly Measurement[]): void {
  const store = tx.objectStore(MEASUREMENTS_STORE);
  for (const scan of list) store.put(scan);
}

/**
 * Writes every scan in one transaction: all of them or none.
 * @param db - the open database.
 * @param list - the scans.
 * @returns when the transaction is committed.
 */
async function writeScans(db: IDBDatabase, list: readonly Measurement[]): Promise<void> {
  const tx = db.transaction(MEASUREMENTS_STORE, "readwrite");
  try {
    putAll(tx, list);
  } catch (error) {
    // `put` can throw at once; without abort the earlier puts would still commit.
    tx.abort();
    throw error;
  }
  await transactionDone(tx);
}

/**
 * @param factory - `indexedDB` in the browser; a fake one in tests.
 * @returns the store kept in IndexedDB.
 */
export function indexedDbMeasurementStore(factory: IDBFactory): MeasurementStore {
  return {
    readAll: () => withDb(factory, readScans),
    saveAll: (list) => withDb(factory, (db) => writeScans(db, list)),
  };
}
