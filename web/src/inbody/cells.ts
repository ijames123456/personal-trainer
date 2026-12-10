import { BANGKOK_OFFSET_MS, BUDDHIST_YEAR_FROM, DAY_MS, EARLIEST_YEAR } from "./limits";
import type { DateErrorCode } from "./types";

export type Cell = { kind: "null" } | { kind: "ok"; value: number } | { kind: "invalid" };

export type DateCell = { ok: true; ms: number } | { ok: false; code: DateErrorCode };

// Number() alone also accepts "1e2", "0x10" and "Infinity", so check the shape first.
const DECIMAL = /^-?\d+(\.\d+)?$/;
const TIMESTAMP = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/;

/**
 * Reads a numeric cell.
 * @param text - the cell text.
 * @returns null for `-` or an empty cell, the number, or invalid.
 */
export function parseCell(text: string): Cell {
  const trimmed = text.trim();
  if (trimmed === "-" || trimmed === "") return { kind: "null" };
  if (!DECIMAL.test(trimmed)) return { kind: "invalid" };
  return { kind: "ok", value: Number(trimmed) };
}

/**
 * Reads a `yyyyMMddHHmmss` time written in Bangkok local time.
 * @param text - the cell text.
 * @param now - the current time in epoch milliseconds.
 * @returns epoch milliseconds, or the reason it was refused.
 */
export function parseMeasuredAt(text: string, now: number): DateCell {
  const match = TIMESTAMP.exec(text.trim());
  if (!match) return { ok: false, code: "bad_date" };
  const [year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0] = match.slice(1).map(Number);
  if (year >= BUDDHIST_YEAR_FROM) return { ok: false, code: "buddhist_year" };
  const local = Date.UTC(year, month - 1, day, hour, minute, second);
  // Date.UTC rolls Feb 30 over to March, so format the result back and compare.
  const roundTrip = new Date(local).toISOString().replace(/\D/g, "").slice(0, 14);
  if (year < EARLIEST_YEAR || roundTrip !== match[0]) return { ok: false, code: "bad_date" };
  const ms = local - BANGKOK_OFFSET_MS;
  // One day of slack for a scanner clock that runs ahead.
  if (ms > now + DAY_MS) return { ok: false, code: "future_date" };
  return { ok: true, ms };
}
