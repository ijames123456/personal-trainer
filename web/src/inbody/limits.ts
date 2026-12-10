// Limits from ROADMAP section 4. They are checked before the expensive work.
export const MAX_BYTES = 1_048_576;
export const MAX_ROWS = 2000;
export const MAX_LISTED = 20;

/** Thailand is +07:00 all year (no daylight saving), so a fixed offset is enough. */
export const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const EARLIEST_YEAR = 2000;
/** A year this large can only be a Buddhist year. */
export const BUDDHIST_YEAR_FROM = 2400;
// Columns the app has no name for are kept by header text, so bound both.
export const MAX_EXTRA_COLUMNS = 100;
export const MAX_HEADER_LENGTH = 100;
