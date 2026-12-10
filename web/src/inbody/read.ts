import { leanMassMismatch } from "../energy/formulas";
import { parseCell, parseMeasuredAt } from "./cells";
import { COLUMNS, type ColumnSpec } from "./columns";
import { parseCsv, stripBom } from "./csv";
import { mapHeaders, type ExtraColumn } from "./headers";
import { MAX_LISTED, MAX_ROWS } from "./limits";
import type { ColumnKey, ExtraValues, ImportError, ImportResult, ImportWarning, Measurement } from "./types";

/** What one row needs to be read. */
interface RowContext {
  positions: ReadonlyMap<ColumnKey, number>;
  width: number;
  now: number;
}

type RowResult = { ok: true; measurement: Measurement } | { ok: false; errors: ImportError[] };

/**
 * Wraps errors as a refused file.
 * @param errors - every error found.
 * @returns the first MAX_LISTED errors and the total count.
 */
export function refused(errors: readonly ImportError[]): ImportResult {
  return { ok: false, errors: errors.slice(0, MAX_LISTED), total: errors.length };
}

/**
 * Reads one cell into the measurement.
 * @param column - which column this is.
 * @param text - the cell text.
 * @param now - current time in epoch milliseconds.
 * @param measurement - filled in place.
 * @returns the error code, or undefined when the cell is fine.
 */
function readCell(
  column: ColumnSpec,
  text: string,
  now: number,
  measurement: Measurement,
): ImportError["code"] | undefined {
  if (column.key === "measuredAt") {
    const date = parseMeasuredAt(text, now);
    if (!date.ok) return date.code;
    measurement.measuredAt = date.ms;
    return undefined;
  }
  const cell = parseCell(text);
  if (cell.kind === "invalid") return "bad_number";
  if (cell.kind === "null") {
    measurement.values[column.key] = null;
    return column.required ? "missing_value" : undefined;
  }
  if (cell.value < column.min || cell.value > column.max) return "out_of_range";
  measurement.values[column.key] = cell.value;
  return undefined;
}

/**
 * Reads one data record.
 * @param record - the cells.
 * @param row - 1-based row number, header included.
 * @param context - column positions, header width and current time.
 * @returns the measurement, or every error of the row.
 */
function readRow(record: readonly string[], row: number, context: RowContext): RowResult {
  // A short or long row has shifted cells: reading it would put values in the wrong column.
  if (record.length !== context.width) return { ok: false, errors: [{ code: "ragged_row", row }] };
  const measurement: Measurement = { measuredAt: 0, values: {}, extra: {} };
  const errors: ImportError[] = [];
  for (const column of COLUMNS) {
    const position = context.positions.get(column.key);
    if (position === undefined) continue;
    const code = readCell(column, record[position] ?? "", context.now, measurement);
    if (code) errors.push({ code, row, column: column.key });
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, measurement };
}

/**
 * A column is kept only when the whole of it is numbers. Text is most likely an
 * identity (a name or an ID), and a half-stored column would look complete.
 * @param records - the data records.
 * @param index - the column position.
 * @returns true when every cell is empty, `-` or a finite number.
 */
function isNumberColumn(records: readonly string[][], index: number): boolean {
  return records.every((record) => {
    const cell = parseCell(record[index] ?? "");
    // 400 digits pass the shape check and become Infinity.
    return cell.kind === "null" || (cell.kind === "ok" && Number.isFinite(cell.value));
  });
}

/**
 * Reads the extra columns of one record.
 * @param record - the cells.
 * @param columns - the number columns to keep.
 * @returns the values by header name.
 */
function readExtra(record: readonly string[], columns: readonly ExtraColumn[]): ExtraValues {
  // fromEntries makes own properties, so a header such as "__proto__" is harmless.
  return Object.fromEntries(
    columns.map(({ name, index }) => {
      const cell = parseCell(record[index] ?? "");
      return [name, cell.kind === "ok" ? cell.value : null];
    }),
  );
}

/**
 * Compares the lean mass from the scale with the one implied by the BMR.
 * @param measurement - one scan.
 * @returns true when all three values exist and disagree.
 */
function isMismatch({ values }: Measurement): boolean {
  const { weightKg, fatMassKg, bmrKcal } = values;
  if (typeof weightKg !== "number" || typeof fatMassKg !== "number" || typeof bmrKcal !== "number") {
    return false;
  }
  return leanMassMismatch(weightKg, fatMassKg, bmrKcal);
}

/**
 * Looks for things that are odd but not wrong enough to refuse the file.
 * @param measurements - all scans in file order; index 0 is row 2.
 * @returns the warnings in row order.
 */
function findWarnings(measurements: readonly Measurement[]): ImportWarning[] {
  const warnings: ImportWarning[] = [];
  const firstRowByTime = new Map<number, number>();
  for (const [index, measurement] of measurements.entries()) {
    const row = index + 2;
    if (isMismatch(measurement)) warnings.push({ code: "lean_mass_mismatch", row });
    const firstRow = firstRowByTime.get(measurement.measuredAt);
    if (firstRow === undefined) firstRowByTime.set(measurement.measuredAt, row);
    else warnings.push({ code: "duplicate_time", row, firstRow });
  }
  return warnings;
}

/**
 * Drops blank lines at the end, which editors and spreadsheets add. A blank line
 * between rows stays, so it is reported and later row numbers do not shift.
 * @param records - all records of the file.
 * @returns the records without the trailing blank ones.
 */
function trimBlankEnd(records: readonly string[][]): string[][] {
  const last = records.findLastIndex((record) => record.length > 1 || record[0] !== "");
  return records.slice(0, last + 1);
}

/**
 * Reads the text of an InBody export. One bad row refuses the whole file: a
 * silently shorter history would look correct.
 * @param text - the file content.
 * @param now - current time in epoch milliseconds.
 * @returns the measurements with warnings, or why the file was refused.
 */
export function readInBodyText(text: string, now: number): ImportResult {
  const csv = parseCsv(stripBom(text));
  if (!csv.ok) return refused([{ code: csv.code, row: csv.row }]);
  const [header, ...records] = trimBlankEnd(csv.records);
  if (!header || records.length === 0) return refused([{ code: "empty_file" }]);
  if (records.length > MAX_ROWS) return refused([{ code: "too_many_rows" }]);
  const headers = mapHeaders(header);
  if (!headers.ok) return refused(headers.errors);

  const context: RowContext = { positions: headers.positions, width: header.length, now };
  const rows = records.map((record, index) => readRow(record, index + 2, context));
  const errors = rows.flatMap((result) => (result.ok ? [] : result.errors));
  if (errors.length > 0) return refused(errors);
  const kept = headers.extra.filter((column) => isNumberColumn(records, column.index));
  // No row failed, so rows and records line up.
  const measurements = rows.flatMap((result, index) =>
    result.ok ? [{ ...result.measurement, extra: readExtra(records[index] ?? [], kept) }] : [],
  );
  return {
    ok: true,
    measurements,
    keptColumns: kept.map((column) => column.name),
    skippedColumns: headers.skipped + headers.extra.length - kept.length,
    warnings: findWarnings(measurements),
  };
}
