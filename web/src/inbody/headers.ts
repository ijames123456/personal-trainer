import { COLUMNS } from "./columns";
import type { ColumnKey, ImportError } from "./types";

export type HeaderResult =
  | { ok: true; positions: Map<ColumnKey, number>; skipped: number }
  | { ok: false; errors: ImportError[] };

/**
 * Makes two spellings of one header compare equal. NFKC, not NFC: Thai sara am
 * has only a compatibility decomposition, so NFC leaves both encodings as they are.
 * @param header - a header cell.
 * @returns the trimmed, normalised header with single spaces.
 */
export function normalizeHeader(header: string): string {
  return header.normalize("NFKC").trim().replace(/\s+/g, " ");
}

const KEY_BY_HEADER: ReadonlyMap<string, ColumnKey> = new Map(
  COLUMNS.map((column) => [normalizeHeader(column.header), column.key]),
);

/**
 * Finds each known column by its name, so a new column order does no harm.
 * @param row - the header record.
 * @returns the column positions and how many columns were ignored, or errors.
 */
export function mapHeaders(row: readonly string[]): HeaderResult {
  const positions = new Map<ColumnKey, number>();
  const errors: ImportError[] = [];
  let skipped = 0;
  for (const [index, header] of row.entries()) {
    const key = KEY_BY_HEADER.get(normalizeHeader(header));
    if (key === undefined) skipped += 1;
    else if (positions.has(key)) errors.push({ code: "duplicate_column", row: 1, column: key });
    else positions.set(key, index);
  }
  for (const column of COLUMNS) {
    if (column.required && !positions.has(column.key)) {
      errors.push({ code: "missing_column", row: 1, column: column.key });
    }
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, positions, skipped };
}
