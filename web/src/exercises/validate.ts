import { isMuscleGroup, type ExerciseField, type NewExercise } from "./types";

/** Same limit as Go `maxNameLength`; counted in code points, not UTF-16 units. */
export const MAX_NAME_LENGTH = 100;

/** Errors per field. A missing key means that field is fine. */
export type FieldErrors = Partial<Record<ExerciseField, string>>;

/** Matches Unicode category Cc, the same set as Go `unicode.IsControl`. */
const CONTROL_CHARS = /\p{Cc}/u;

/**
 * Counts characters the way Go `utf8.RuneCountInString` does.
 * `"💪".length` is 2 (UTF-16 units); spreading the string walks code points.
 * @param text - the string to measure.
 * @returns the number of code points in text.
 */
export function countRunes(text: string): number {
  // Array.from iterates code points, like Go's range over a string. We want code
  // points (not grapheme clusters) to match the server, so Intl.Segmenter is wrong here.
  return Array.from(text).length;
}

const NEL = String.fromCharCode(0x85);
const BOM = String.fromCharCode(0xfeff);

/**
 * Tells whether one UTF-16 unit is white space as Go `unicode.IsSpace` sees it.
 * JS `\s` differs from Go in two code points: it has U+FEFF (Go does not) and
 * lacks U+0085 (Go has it). A comparison of every code point (Node 24, Unicode 17)
 * found no other difference. All white space is in the BMP, so one unit is enough.
 * @param unit - a string of length 1.
 * @returns true when Go would count it as white space.
 */
function isGoSpace(unit: string): boolean {
  return unit !== BOM && (unit === NEL || /^\s$/u.test(unit));
}

/**
 * Trims like Go `strings.TrimSpace`, so the client never refuses a name the
 * server would accept (or the other way round) because of U+0085 or U+FEFF.
 * Two index loops, not a regex: `(\s+)$` backtracks quadratically on a long
 * run of spaces followed by a letter.
 * @param text - the string to trim.
 * @returns text without white space at both ends.
 */
export function goTrim(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && isGoSpace(text.charAt(start))) start++;
  while (end > start && isGoSpace(text.charAt(end - 1))) end--;
  return text.slice(start, end);
}
/**
 * Checks the name rules and returns a message, or undefined when the name is fine.
 * The server stays the authority: this only saves a round trip.
 * @param rawName - the name as typed; it is trimmed here.
 * @returns a message for the user, or undefined when the name is valid.
 */
function nameError(rawName: string): string | undefined {
  const name = goTrim(rawName);
  if (name === "") return "must not be blank";
  if (countRunes(name) > MAX_NAME_LENGTH) return `must be at most ${String(MAX_NAME_LENGTH)} characters`;
  if (CONTROL_CHARS.test(name)) return "must not contain control characters";
  return undefined;
}

/** Server IDs are `e_` + 32 lower-case hex digits (128 random bits). */
const EXERCISE_ID = /^e_[0-9a-f]{32}$/;

/**
 * Checks the shape of an exercise ID, so a typo never reaches the server.
 * @param id - the text typed by the user.
 * @returns true when id looks like a server-made ID.
 */
export function isExerciseId(id: string): boolean {
  return EXERCISE_ID.test(id);
}

/**
 * Validates a new exercise and reports every bad field at once
 * (the server reports only the first one).
 * @param input - the form values.
 * @returns an object with one message per bad field; empty when all is fine.
 */
export function validateNewExercise(input: NewExercise): FieldErrors {
  const errors: FieldErrors = {};
  const name = nameError(input.name);
  if (name !== undefined) errors.name = name;
  if (!isMuscleGroup(input.group)) errors.group = "must be one of the known muscle groups";
  return errors;
}
