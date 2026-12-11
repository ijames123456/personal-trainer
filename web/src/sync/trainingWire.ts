// The JSON of the training API, mapped by hand in both directions. Every field
// is listed one by one: the server refuses an unknown field, and a type that
// grows a property must not send it by accident. Personal data: never log it.
import { isRecord } from "../api/client";
import { parseProgramRecord, parseWorkoutRecord } from "../workouts/records";
import type { DeletedProgram, Program, Workout, WorkoutEntry } from "../workouts/types";

/** Same as Go `workout.MaxBatch`: the most workouts of one request. */
export const MAX_BATCH = 20;
/** Same as the server's body limit of `POST /me/workouts`. */
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
/** Same as Go `workout.MaxClockSkew`: how far ahead a time may be. */
export const MAX_CLOCK_SKEW_MS = 24 * 60 * 60 * 1000;

const WORKOUT_ID = /^w_[0-9a-f]{32}$/;
const PROGRAM_ID = /^p_[0-9a-f]{32}$/;
/** The bytes of `{"items":[]}`. */
const ENVELOPE_BYTES = 12;

/** A finished workout, the only kind that is sent. */
export type FinishedWorkout = Workout & { finishedAt: number };

export type UploadStatus = "created" | "exists" | "conflict" | "invalid";
const STATUSES: ReadonlySet<string> = new Set<UploadStatus>(["created", "exists", "conflict", "invalid"]);

/** The answer for one uploaded workout, in the order sent. */
export interface UploadResult {
  /** Empty when the sent ID was malformed. */
  id: string;
  status: UploadStatus;
}

/** A list of the server: what this version can read, and the IDs of the rest. */
export interface Readable<T> {
  items: T[];
  /** Empty text for an item without a usable ID. */
  refused: string[];
}

/** A program as the server holds it: its content, or the mark that it was deleted. */
export type RemoteProgram = { kind: "live"; program: Program } | { kind: "deleted"; id: string; updatedAt: number };

/**
 * @param workout - the workout.
 * @returns true when it has a finish time.
 */
export function isFinished(workout: Workout): workout is FinishedWorkout {
  return workout.finishedAt !== null;
}

/**
 * @param entry - one exercise of a workout.
 * @returns its JSON; `target` is left out when there is none.
 */
function entryToWire({ key, exerciseId, exerciseName, target, sets }: WorkoutEntry) {
  return {
    key,
    exercise_id: exerciseId,
    exercise_name: exerciseName,
    ...(target === undefined
      ? {}
      : { target: { sets: target.sets, reps_min: target.repsMin, reps_max: target.repsMax } }),
    sets: sets.map(({ reps, weightKg, loggedAt }) => ({ reps, weight_kg: weightKg, logged_at: loggedAt })),
  };
}

/**
 * The server compares a repeat field by field, so the same workout must always
 * give the same JSON.
 * @param workout - a finished workout.
 * @returns its JSON; the program ID and name go together or not at all.
 */
export function workoutToWire({ id, startedAt, finishedAt, programId, programName, entries }: FinishedWorkout) {
  const program =
    programId === undefined || programName === undefined ? {} : { program_id: programId, program_name: programName };
  return { id, started_at: startedAt, finished_at: finishedAt, ...program, entries: entries.map(entryToWire) };
}

/**
 * @param program - a program.
 * @returns the body of `PUT /me/programs/{id}`; the ID is in the URL.
 */
export function programToWire({ name, items, updatedAt }: Program) {
  return {
    name,
    items: items.map(({ key, exerciseId, exerciseName, target }) => ({
      key,
      exercise_id: exerciseId,
      exercise_name: exerciseName,
      target: { sets: target.sets, reps_min: target.repsMin, reps_max: target.repsMax },
    })),
    updated_at: updatedAt,
    deleted: false,
  };
}

/**
 * @param tombstone - a deleted program.
 * @returns the body that deletes it on the server.
 */
export function tombstoneToWire({ updatedAt }: DeletedProgram) {
  return { updated_at: updatedAt, deleted: true };
}

/**
 * @param value - anything.
 * @returns its properties, or an empty object.
 */
function asRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

/**
 * @param value - anything.
 * @param map - changes one item.
 * @returns the mapped list, or the value unchanged when it is not a list, so
 *   the checks that follow refuse it.
 */
function mapList(value: unknown, map: (item: unknown) => unknown): unknown {
  return Array.isArray(value) ? (value as unknown[]).map(map) : value;
}

/**
 * @param json - parsed JSON of an answer.
 * @param key - the name of a list in it.
 * @param parse - checks one item.
 * @returns every item, or undefined when it is not a list or one item is bad.
 */
function parseList<T>(json: unknown, key: string, parse: (item: unknown) => T | undefined): T[] | undefined {
  const list = asRecord(json)[key];
  if (!Array.isArray(list)) return undefined;
  const items = (list as unknown[]).map(parse);
  return items.every((item): item is T => item !== undefined) ? items : undefined;
}

/**
 * One bad record must not stop the sync of all the others for ever.
 * @param json - parsed JSON of an answer.
 * @param parse - checks one item of `items`.
 * @returns the readable items, or undefined when there is no list at all.
 */
function parseReadable<T>(json: unknown, parse: (item: unknown) => T | undefined): Readable<T> | undefined {
  const list = asRecord(json)["items"];
  if (!Array.isArray(list)) return undefined;
  const found: Readable<T> = { items: [], refused: [] };
  for (const value of list as unknown[]) {
    const item = parse(value);
    const id = asRecord(value)["id"];
    if (item === undefined) found.refused.push(typeof id === "string" ? id : "");
    else found.items.push(item);
  }
  return found;
}

/**
 * @param value - one ID.
 * @returns it, or undefined when it is not a workout ID.
 */
function parseId(value: unknown): string | undefined {
  return typeof value === "string" && WORKOUT_ID.test(value) ? value : undefined;
}

/**
 * @param json - `{"ids":[...]}`.
 * @returns the IDs, or undefined.
 */
export function parseIds(json: unknown): string[] | undefined {
  return parseList(json, "ids", parseId);
}

/**
 * Maps the server's names to the device's, for `records.ts` to check.
 * @param value - a target, or undefined.
 * @returns the device shape.
 */
function targetFromWire(value: unknown) {
  if (value === undefined) return undefined;
  const { sets, reps_min: repsMin, reps_max: repsMax } = asRecord(value);
  return { sets, repsMin, repsMax };
}

/**
 * @param value - a set.
 * @returns the device shape.
 */
function setFromWire(value: unknown) {
  const { reps, weight_kg: weightKg, logged_at: loggedAt } = asRecord(value);
  return { reps, weightKg, loggedAt };
}

/**
 * @param value - an entry of a workout or an item of a program.
 * @returns the device shape.
 */
function entryFromWire(value: unknown) {
  const { key, exercise_id: exerciseId, exercise_name: exerciseName, target, sets } = asRecord(value);
  return { key, exerciseId, exerciseName, target: targetFromWire(target), sets: mapList(sets, setFromWire) };
}

/**
 * Downloaded data meets the same rules as stored data.
 * @param value - one workout of the server.
 * @returns the finished workout, or undefined.
 */
function parseWorkout(value: unknown): FinishedWorkout | undefined {
  const raw = asRecord(value);
  const workout = parseWorkoutRecord({
    id: raw["id"],
    startedAt: raw["started_at"],
    finishedAt: raw["finished_at"],
    programId: raw["program_id"],
    programName: raw["program_name"],
    entries: mapList(raw["entries"], entryFromWire),
  });
  if (workout === undefined || !WORKOUT_ID.test(workout.id)) return undefined;
  return isFinished(workout) ? workout : undefined;
}

/**
 * @param json - `{"items":[...]}`.
 * @returns the workouts, or undefined.
 */
export function parseWorkouts(json: unknown): Readable<FinishedWorkout> | undefined {
  return parseReadable(json, parseWorkout);
}

/**
 * @param value - one result of an upload.
 * @returns the result, or undefined.
 */
function parseUploadResult(value: unknown): UploadResult | undefined {
  const { id, status } = asRecord(value);
  if (typeof id !== "string" || typeof status !== "string" || !STATUSES.has(status)) return undefined;
  return { id, status: status as UploadStatus };
}

/**
 * @param json - `{"results":[...]}`.
 * @param sent - how many workouts were sent.
 * @returns one result per sent workout, or undefined.
 */
export function parseUploadResults(json: unknown, sent: number): UploadResult[] | undefined {
  const results = parseList(json, "results", parseUploadResult);
  return results?.length === sent ? results : undefined;
}

/**
 * @param value - a program or a tombstone of the server.
 * @returns it, or undefined.
 */
export function parseProgram(value: unknown): RemoteProgram | undefined {
  const { id, name, items, updated_at: updatedAt, deleted } = asRecord(value);
  if (typeof id !== "string" || !PROGRAM_ID.test(id) || typeof updatedAt !== "number") return undefined;
  if (deleted === true) return { kind: "deleted", id, updatedAt };
  const program = parseProgramRecord({ id, name, items: mapList(items, entryFromWire), updatedAt });
  return program === undefined ? undefined : { kind: "live", program };
}

/**
 * @param json - `{"items":[...]}`.
 * @returns the programs and tombstones, or undefined.
 */
export function parsePrograms(json: unknown): Readable<RemoteProgram> | undefined {
  return parseReadable(json, parseProgram);
}

/**
 * @param workout - a finished workout.
 * @returns the bytes of its JSON in UTF-8.
 */
function wireBytes(workout: FinishedWorkout): number {
  return new TextEncoder().encode(JSON.stringify(workoutToWire(workout))).length;
}

/**
 * @param list - the workouts to send.
 * @returns groups of at most 20 whose request body stays within 2 MiB.
 */
export function uploadBatches(list: readonly FinishedWorkout[]): FinishedWorkout[][] {
  const batches: FinishedWorkout[][] = [];
  let batch: FinishedWorkout[] = [];
  let bytes = ENVELOPE_BYTES;
  for (const workout of list) {
    // One more for the comma.
    const size = wireBytes(workout) + 1;
    if (batch.length === MAX_BATCH || (batch.length > 0 && bytes + size > MAX_UPLOAD_BYTES)) {
      batches.push(batch);
      batch = [];
      bytes = ENVELOPE_BYTES;
    }
    batch.push(workout);
    bytes += size;
  }
  if (batch.length > 0) batches.push(batch);
  return batches;
}

/**
 * @param workout - a finished workout.
 * @param now - the time of the device.
 * @returns false when one of its times is more than a day ahead, which the
 *   server refuses.
 */
export function isWithinSkew({ startedAt, finishedAt, entries }: FinishedWorkout, now: number): boolean {
  const times = [startedAt, finishedAt, ...entries.flatMap((entry) => entry.sets.map((set) => set.loggedAt))];
  return times.every((time) => time <= now + MAX_CLOCK_SKEW_MS);
}
