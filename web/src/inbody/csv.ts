export type CsvResult =
  | { ok: true; records: string[][] }
  | { ok: false; code: "unterminated_quote"; row: number };

/** Where the reader is: outside quotes, inside them, or just after a quote inside them. */
type Mode = "plain" | "quoted" | "quoteSeen";

interface State {
  mode: Mode;
  field: string;
  record: string[];
  records: string[][];
}

/**
 * Removes the byte order mark that some exports put before the first header.
 * @param text - the file content.
 * @returns the text without a leading U+FEFF.
 */
export function stripBom(text: string): string {
  return text.startsWith("\uFEFF") ? text.slice(1) : text;
}

/**
 * Closes the current field.
 * @param state - the reader state, changed in place.
 */
function endField(state: State): void {
  state.record.push(state.field);
  state.field = "";
  state.mode = "plain";
}

/**
 * Closes the current field and record.
 * @param state - the reader state, changed in place.
 */
function endRecord(state: State): void {
  endField(state);
  state.records.push(state.record);
  state.record = [];
}

/**
 * Handles a character outside quotes.
 * @param state - the reader state, changed in place.
 * @param ch - one character.
 */
function plainStep(state: State, ch: string): void {
  if (ch === ",") endField(state);
  else if (ch === "\n") endRecord(state);
  else if (ch === '"' && state.field === "") state.mode = "quoted";
  // The \r of a CRLF line end is dropped.
  else if (ch !== "\r") state.field += ch;
}

/**
 * Handles a character inside quotes, where commas and line breaks are text.
 * @param state - the reader state, changed in place.
 * @param ch - one character.
 */
function quotedStep(state: State, ch: string): void {
  if (ch === '"') state.mode = "quoteSeen";
  else state.field += ch;
}

/**
 * Handles the character after a quote inside quotes: a second quote is one
 * literal quote, anything else means the quoted part ended.
 * @param state - the reader state, changed in place.
 * @param ch - one character.
 */
function quoteSeenStep(state: State, ch: string): void {
  if (ch === '"') {
    state.field += ch;
    state.mode = "quoted";
    return;
  }
  state.mode = "plain";
  plainStep(state, ch);
}

const STEPS: Readonly<Record<Mode, (state: State, ch: string) => void>> = {
  plain: plainStep,
  quoted: quotedStep,
  quoteSeen: quoteSeenStep,
};

/**
 * Splits comma separated text into records (RFC 4180 quoting). A stray quote
 * inside a field is kept or dropped instead of refused: the cell and header
 * checks that follow reject what it breaks.
 * @param text - the file content without a byte order mark.
 * @returns the records, or the 1-based record where a quote was never closed.
 */
export function parseCsv(text: string): CsvResult {
  const state: State = { mode: "plain", field: "", record: [], records: [] };
  for (const ch of text) STEPS[state.mode](state, ch);
  if (state.mode === "quoted") {
    return { ok: false, code: "unterminated_quote", row: state.records.length + 1 };
  }
  // The last line may have no line break. After one, nothing is pending.
  const pending = state.field !== "" || state.record.length > 0 || state.mode === "quoteSeen";
  if (pending) endRecord(state);
  return { ok: true, records: state.records };
}
