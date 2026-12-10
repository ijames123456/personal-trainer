/** Number columns the app reads. */
export type NumberKey = "weightKg" | "bmi" | "bodyFatPercent" | "fatMassKg" | "bmrKcal";

export type ColumnKey = "measuredAt" | NumberKey;

/** Number columns without a name in the app, keyed by their normalised header. */
export type ExtraValues = Record<string, number | null>;

/** One InBody scan. */
export interface Measurement {
  /** Epoch milliseconds. */
  measuredAt: number;
  /** `null` is a `-` or empty cell; a missing key is a column the file does not have. */
  values: Partial<Record<NumberKey, number | null>>;
  extra: ExtraValues;
}

export type DateErrorCode = "bad_date" | "buddhist_year" | "future_date";

export type ImportErrorCode =
  | DateErrorCode
  | "too_large"
  | "not_utf8"
  | "read_failed"
  | "unterminated_quote"
  | "empty_file"
  | "too_many_rows"
  | "missing_column"
  | "duplicate_column"
  | "ragged_row"
  | "missing_value"
  | "bad_number"
  | "out_of_range";

/**
 * Why a file was refused. It says where, never what: the cell holds health data,
 * so there is deliberately no field that could carry it.
 */
export interface ImportError {
  code: ImportErrorCode;
  /** 1-based; the header is row 1, as in a spreadsheet. */
  row?: number;
  column?: ColumnKey;
}

export type ImportWarning =
  | { code: "lean_mass_mismatch"; row: number }
  | { code: "duplicate_time"; row: number; firstRow: number };

export type ImportResult =
  | {
      ok: true;
      measurements: Measurement[];
      /** Headers of the extra columns that are kept, for the preview. */
      keptColumns: string[];
      skippedColumns: number;
      warnings: ImportWarning[];
    }
  /** `errors` is capped; `total` counts all of them. */
  | { ok: false; errors: ImportError[]; total: number };
