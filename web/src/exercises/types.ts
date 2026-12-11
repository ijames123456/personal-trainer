/**
 * The muscle groups the API knows. `as const` keeps the exact strings, so the
 * union type below is derived from this one list (single source of truth).
 */
export const MUSCLE_GROUPS = ["chest", "back", "legs", "shoulders", "arms", "core"] as const;

/** One muscle group: a union of string literals, not a TS `enum`. */
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

/** A fixed list used only for membership checks is a Set (SonarQube rule). */
const KNOWN_GROUPS: ReadonlySet<string> = new Set<string>(MUSCLE_GROUPS);

/**
 * Type guard: tells TypeScript that `value` is a MuscleGroup when it returns true.
 * @param value - any string, such as the value of a <select>.
 * @returns true when value is one of MUSCLE_GROUPS.
 */
export function isMuscleGroup(value: string): value is MuscleGroup {
  return KNOWN_GROUPS.has(value);
}

/** One exercise as the API returns it (mirrors Go `exerciseResponse`). */
export interface Exercise {
  id: string;
  name: string;
  group: MuscleGroup;
}

/** The body of POST /exercises. */
export interface NewExercise {
  /** Made by the client, so sending the same exercise again creates nothing new. */
  id?: string;
  name: string;
  group: string;
}

/** The fields a form error can point at. */
export type ExerciseField = "name" | "group";

/** An error the client can show: either from the server envelope or made locally. */
export interface ApiError {
  /** `validation`, `not_found`... from the server, or `network` / `unavailable` / `bad_response` made here. */
  code: string;
  field?: string;
  message: string;
  /** Every broken field, when the server reports more than one. */
  fields?: readonly FieldError[];
}

/** One broken field of a request. */
export interface FieldError {
  field: string;
  message: string;
}

/**
 * Result of a call, as a discriminated union: check `ok` first and TypeScript
 * narrows to `data` or `error`. Same idea as C# `Result<T>` or Go `(T, error)`.
 */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };
