import { COLUMNS } from "./columns";
import { MAX_EXTRA_COLUMNS, MAX_HEADER_LENGTH } from "./limits";
import type { ColumnKey, ImportError } from "./types";

/** A column the app has no name for. */
export interface ExtraColumn {
  name: string;
  index: number;
}

export type HeaderResult =
  | { ok: true; positions: Map<ColumnKey, number>; extra: ExtraColumn[]; skipped: number }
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
 * Picks the unknown columns that can be stored by name. A blank, very long or
 * repeated header cannot be a safe key, so it is left out.
 * @param unknown - the unknown columns in file order, names normalised.
 * @returns at most MAX_EXTRA_COLUMNS columns with unique names.
 */
function usableExtra(unknown: readonly ExtraColumn[]): ExtraColumn[] {
  const counts = new Map<string, number>();
  for (const { name } of unknown) counts.set(name, (counts.get(name) ?? 0) + 1);
  return unknown
    .filter(({ name }) => name !== "" && name.length <= MAX_HEADER_LENGTH && counts.get(name) === 1)
    .slice(0, MAX_EXTRA_COLUMNS);
}

/**
 * Finds each known column by its name, so a new column order does no harm.
 * @param row - the header record.
 * @returns the known positions, the extra columns and how many were ignored, or errors.
 */
export function mapHeaders(row: readonly string[]): HeaderResult {
  const positions = new Map<ColumnKey, number>();
  // A set: a header that appears three times is still one error.
  const duplicates = new Set<ColumnKey>();
  const unknown: ExtraColumn[] = [];
  for (const [index, header] of row.entries()) {
    const name = normalizeHeader(header);
    const key = KEY_BY_HEADER.get(name);
    if (key === undefined) unknown.push({ name, index });
    else if (positions.has(key)) duplicates.add(key);
    else positions.set(key, index);
  }
  const errors: ImportError[] = [...duplicates].map((column) => ({ code: "duplicate_column", row: 1, column }));
  for (const column of COLUMNS) {
    if (column.required && !positions.has(column.key)) {
      errors.push({ code: "missing_column", row: 1, column: column.key });
    }
  }
  if (errors.length > 0) return { ok: false, errors };
  const extra = usableExtra(unknown);
  return { ok: true, positions, extra, skipped: unknown.length - extra.length };
}
