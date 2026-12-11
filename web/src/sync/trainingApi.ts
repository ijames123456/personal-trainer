// The only code that sends workouts and programs to the server.
import { request } from "../api/client";
import type { ApiResult } from "../exercises/types";
import type { DeletedProgram, Program } from "../workouts/types";
import {
  parseIds,
  parseProgram,
  parsePrograms,
  parseUploadResults,
  parseWorkouts,
  programToWire,
  tombstoneToWire,
  workoutToWire,
  type FinishedWorkout,
  type Readable,
  type RemoteProgram,
  type UploadResult,
} from "./trainingWire";

/** A program to send: its content, or the mark that it was deleted. */
export type LocalProgram = { kind: "live"; program: Program } | { kind: "deleted"; tombstone: DeletedProgram };

/** The training calls, as one object so a test can pass a fake. */
export interface TrainingApi {
  /** @param signal - cancels the request. @returns the IDs the account holds. */
  workoutIds(signal: AbortSignal): Promise<ApiResult<string[]>>;
  /** @param ids - at most 20. @param signal - cancels. @returns those workouts. */
  workouts(ids: readonly string[], signal: AbortSignal): Promise<ApiResult<Readable<FinishedWorkout>>>;
  /** @param batch - at most 20. @param signal - cancels. @returns one result each, in order. */
  upload(batch: readonly FinishedWorkout[], signal: AbortSignal): Promise<ApiResult<UploadResult[]>>;
  /** @param signal - cancels. @returns the programs and tombstones of the account. */
  programs(signal: AbortSignal): Promise<ApiResult<Readable<RemoteProgram>>>;
  /** @param local - what to store. @param signal - cancels. @returns the copy that won. */
  putProgram(local: LocalProgram, signal: AbortSignal): Promise<ApiResult<RemoteProgram>>;
}

/**
 * @param method - the HTTP method.
 * @param body - the value to send.
 * @param signal - cancels the request.
 * @returns fetch options for a JSON body.
 */
function json(method: "POST" | "PUT", body: unknown, signal: AbortSignal): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal };
}

/**
 * @param local - what to store.
 * @returns its ID and request body.
 */
function programRequest(local: LocalProgram) {
  return local.kind === "live"
    ? { id: local.program.id, body: programToWire(local.program) }
    : { id: local.tombstone.id, body: tombstoneToWire(local.tombstone) };
}

export const trainingApi: TrainingApi = {
  workoutIds: (signal) => request("/me/workouts/ids", { signal }, parseIds),
  workouts: (ids, signal) => {
    const query = ids.map((id) => `id=${encodeURIComponent(id)}`).join("&");
    return request(`/me/workouts?${query}`, { signal }, parseWorkouts);
  },
  upload: (batch, signal) =>
    request("/me/workouts", json("POST", { items: batch.map(workoutToWire) }, signal), (body) =>
      parseUploadResults(body, batch.length),
    ),
  programs: (signal) => request("/me/programs", { signal }, parsePrograms),
  putProgram: (local, signal) => {
    const { id, body } = programRequest(local);
    return request(`/me/programs/${encodeURIComponent(id)}`, json("PUT", body, signal), parseProgram);
  },
};
