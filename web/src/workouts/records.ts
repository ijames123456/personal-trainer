// Checks stored records: an older or newer version of the app may have written
// them, so they are as untrusted as a server answer.
import type { ExerciseRef, PlannedExercise, Program, Target, Workout, WorkoutEntry, WorkSet } from "./types";
import { isReps, isTarget, isWeight, MAX_ENTRIES, MAX_ITEMS, MAX_SETS, programNameError } from "./validate";

/**
 * @param value - anything read from storage.
 * @returns its properties, or an empty object when it is not an object.
 */
function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

/**
 * @param value - a stored list.
 * @param parse - checks one item.
 * @returns every item, or undefined when it is not a list or one item is bad.
 */
function parseAll<T>(value: unknown, parse: (item: unknown) => T | undefined): T[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = (value as unknown[]).map(parse);
  return items.every((item): item is T => item !== undefined) ? items : undefined;
}

/**
 * @param value - a stored number.
 * @returns true for a finite number.
 */
function isTime(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * @param value - a stored set.
 * @returns the set, or undefined.
 */
function parseSet(value: unknown): WorkSet | undefined {
  const { reps, weightKg, loggedAt } = asRecord(value);
  if (typeof reps !== "number" || typeof weightKg !== "number" || !isTime(loggedAt)) return undefined;
  return isReps(reps) && isWeight(weightKg) ? { reps, weightKg, loggedAt } : undefined;
}

/**
 * @param value - a stored target.
 * @returns the target, or undefined.
 */
function parseTarget(value: unknown): Target | undefined {
  const { sets, repsMin, repsMax } = asRecord(value);
  if (typeof sets !== "number" || typeof repsMin !== "number" || typeof repsMax !== "number") return undefined;
  const target = { sets, repsMin, repsMax };
  return isTarget(target) ? target : undefined;
}

/**
 * @param record - the properties of an entry or item.
 * @returns its key and exercise, or undefined.
 */
function parseRef(record: Record<string, unknown>): (ExerciseRef & { key: string }) | undefined {
  const { key, exerciseId, exerciseName } = record;
  if (typeof key !== "string" || typeof exerciseId !== "string" || typeof exerciseName !== "string") return undefined;
  return { key, exerciseId, exerciseName };
}

/**
 * @param value - a stored entry.
 * @returns the entry, or undefined.
 */
function parseEntry(value: unknown): WorkoutEntry | undefined {
  const record = asRecord(value);
  const ref = parseRef(record);
  const sets = parseAll(record["sets"], parseSet);
  if (ref === undefined || sets === undefined || sets.length > MAX_SETS) return undefined;
  // A target is only a hint, so a bad one is dropped. The sets are the data: a
  // bad one refuses the workout, so a part of it is never saved back.
  const target = parseTarget(record["target"]);
  return { ...ref, sets, ...(target === undefined ? {} : { target }) };
}

/**
 * @param value - a stored program item.
 * @returns the item, or undefined.
 */
function parseItem(value: unknown): PlannedExercise | undefined {
  const record = asRecord(value);
  const ref = parseRef(record);
  const target = parseTarget(record["target"]);
  return ref === undefined || target === undefined ? undefined : { ...ref, target };
}

/**
 * @param value - a record of the workouts store.
 * @returns the workout, or undefined for a wrong shape.
 */
export function parseWorkoutRecord(value: unknown): Workout | undefined {
  const { id, startedAt, finishedAt, programId, programName, entries } = asRecord(value);
  const parsed = parseAll(entries, parseEntry);
  if (typeof id !== "string" || !isTime(startedAt)) return undefined;
  if (parsed === undefined || parsed.length > MAX_ENTRIES) return undefined;
  if (finishedAt !== null && !isTime(finishedAt)) return undefined;
  const program = typeof programId === "string" && typeof programName === "string" ? { programId, programName } : {};
  return { id, startedAt, finishedAt, ...program, entries: parsed };
}

/**
 * @param value - a record of the programs store.
 * @returns the program, or undefined for a wrong shape.
 */
export function parseProgramRecord(value: unknown): Program | undefined {
  const { id, name, items, updatedAt } = asRecord(value);
  const parsed = parseAll(items, parseItem);
  if (typeof id !== "string" || typeof name !== "string" || !isTime(updatedAt)) return undefined;
  if (programNameError(name) !== undefined) return undefined;
  if (parsed === undefined || parsed.length === 0 || parsed.length > MAX_ITEMS) return undefined;
  return { id, name, items: parsed, updatedAt };
}
