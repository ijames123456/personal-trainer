import { COLUMNS } from "./columns";
import type { ColumnKey } from "./types";

// Every value here is invented. Never copy from a real export.

export type SyntheticRow = Partial<Record<ColumnKey, string>>;

/** A row that passes every check. */
export const GOOD_ROW: SyntheticRow = {
  measuredAt: "20240115083000",
  weightKg: "70.0",
  bmi: "22.9",
  bodyFatPercent: "20.0",
  fatMassKg: "14.0",
  // 370 + 21.6 * 56 kg of lean mass.
  bmrKcal: "1580",
};

/**
 * Builds an export-like CSV from the column table, so the Thai headers are
 * written only there.
 * @param rows - one object per scan; GOOD_ROW fills what is not given.
 * @param extra - invented extra columns: header to one cell per row.
 * @returns the CSV text with CRLF line ends.
 */
export function syntheticCsv(rows: readonly SyntheticRow[], extra: Record<string, string[]> = {}): string {
  const header = [...COLUMNS.map((column) => column.header), ...Object.keys(extra)].join(",");
  const lines = rows.map((row, index) =>
    [
      ...COLUMNS.map((column) => ({ ...GOOD_ROW, ...row })[column.key]),
      ...Object.values(extra).map((cells) => cells[index] ?? ""),
    ].join(","),
  );
  return [header, ...lines, ""].join("\r\n");
}
