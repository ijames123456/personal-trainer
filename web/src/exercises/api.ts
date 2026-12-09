import { isRecord, request } from "../api/client";
import type { ApiResult, Exercise, MuscleGroup, NewExercise } from "./types";
import { isMuscleGroup } from "./types";

/**
 * Checks that a JSON value has the shape of Exercise.
 * @param body - parsed JSON.
 * @returns the Exercise, or undefined when a field is missing or has the wrong type.
 */
export function parseExercise(body: unknown): Exercise | undefined {
  if (!isRecord(body)) return undefined;
  const { id, name, group } = body;
  if (typeof id !== "string" || typeof name !== "string") return undefined;
  if (typeof group !== "string" || !isMuscleGroup(group)) return undefined;
  return { id, name, group };
}

/**
 * Checks the list envelope `{"items":[...]}`; one bad item makes the whole body bad.
 * @param body - parsed JSON.
 * @returns the exercises, or undefined for a wrong shape.
 */
export function parseList(body: unknown): Exercise[] | undefined {
  if (!isRecord(body) || !Array.isArray(body["items"])) return undefined;
  const items: Exercise[] = [];
  for (const raw of body["items"] as unknown[]) {
    const item = parseExercise(raw);
    if (item === undefined) return undefined;
    items.push(item);
  }
  return items;
}

/**
 * Calls POST /exercises.
 * @param input - name and group from the form.
 * @param signal - optional AbortSignal to cancel the request.
 * @returns the created exercise or an error.
 */
export function createExercise(input: NewExercise, signal?: AbortSignal): Promise<ApiResult<Exercise>> {
  return request(
    "/exercises",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      ...(signal ? { signal } : {}),
    },
    parseExercise,
  );
}

/**
 * Calls GET /exercises/{id}. The caller should check the ID shape first
 * (`isExerciseId`); the server still answers `validation` for a bad one.
 * @param id - the exercise ID, `e_` + 32 lower-case hex digits.
 * @param signal - optional AbortSignal to cancel the request.
 * @returns the exercise, or an error such as `not_found`.
 */
export function getExercise(id: string, signal?: AbortSignal): Promise<ApiResult<Exercise>> {
  return request(`/exercises/${encodeURIComponent(id)}`, signal ? { signal } : {}, parseExercise);
}

/**
 * Calls GET /exercises?group=. The API has no "list all", so a group is required.
 * @param group - the muscle group to list.
 * @param signal - optional AbortSignal; the page cancels when the group changes.
 * @returns the exercises of that group or an error.
 */
export function listExercises(group: MuscleGroup, signal?: AbortSignal): Promise<ApiResult<Exercise[]>> {
  return request(
    `/exercises?group=${encodeURIComponent(group)}`,
    signal ? { signal } : {},
    parseList,
  );
}
