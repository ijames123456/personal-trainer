// @vitest-environment node
import { describe, expect, it } from "vitest";
import { exerciseId, keyId, program, programId, workout, workoutId } from "./trainingTestData";
import {
  isWithinSkew,
  MAX_CLOCK_SKEW_MS,
  MAX_UPLOAD_BYTES,
  parseProgram,
  parseUploadResults,
  parseWorkouts,
  programToWire,
  tombstoneToWire,
  uploadBatches,
  workoutToWire,
  type FinishedWorkout,
} from "./trainingWire";

/**
 * @param n - names the workout.
 * @returns the largest workout the app allows, with 4-byte characters.
 */
function largest(n: number): FinishedWorkout {
  const set = { reps: 100, weightKg: 499.75, loggedAt: 9_999_999_999_999 };
  const entries = Array.from({ length: 30 }, (_, index) => ({
    key: keyId(index),
    exerciseId: exerciseId(1),
    exerciseName: "💪".repeat(100),
    target: { sets: 10, repsMin: 100, repsMax: 100 },
    sets: Array.from({ length: 20 }, () => set),
  }));
  return { ...workout(n), programId: programId(1), programName: "💪".repeat(100), entries };
}

describe("training wire", () => {
  it("writes exactly the server's fields", () => {
    const extra = { ...workout(5), note: "must not be sent" };
    expect(workoutToWire(extra)).toEqual({
      id: workoutId(5),
      started_at: 5,
      finished_at: 6,
      entries: [
        {
          key: keyId(1),
          exercise_id: exerciseId(1),
          exercise_name: "Squat",
          sets: [{ reps: 8, weight_kg: 60, logged_at: 5 }],
        },
      ],
    });
  });

  it("puts no ID in a program body, and only two fields in a tombstone", () => {
    expect(Object.keys(programToWire(program(3)))).toEqual(["name", "items", "updated_at", "deleted"]);
    expect(tombstoneToWire({ id: programId(1), updatedAt: 3 })).toEqual({ updated_at: 3, deleted: true });
  });

  it("reads back what it wrote", () => {
    const sent = { ...workout(5), programId: programId(1), programName: "A" };
    expect(parseWorkouts({ items: [workoutToWire(sent)] })).toEqual({ items: [sent], refused: [] });
    expect(parseProgram({ id: programId(1), ...programToWire(program(3)) })).toEqual({
      kind: "live",
      program: program(3),
    });
    expect(parseProgram({ id: programId(1), updated_at: 3, deleted: true })).toEqual({
      kind: "deleted",
      id: programId(1),
      updatedAt: 3,
    });
  });

  it("refuses a wrong shape", () => {
    const unfinished = { ...workoutToWire(workout(5)), finished_at: null };
    expect(parseWorkouts({ items: [{ ...unfinished, id: "w_1" }, unfinished, workoutToWire(workout(6))] })).toEqual({
      items: [workout(6)],
      refused: ["w_1", workoutId(5)],
    });
    expect(parseWorkouts({})).toBeUndefined();
    expect(parseUploadResults({ results: [] }, 1)).toBeUndefined();
    expect(parseUploadResults({ results: [{ id: "", status: "lost" }] }, 1)).toBeUndefined();
  });

  it("makes batches of at most 20 that stay under the body limit", () => {
    const many = Array.from({ length: 45 }, (_, index) => workout(index));
    expect(uploadBatches(many).map((batch) => batch.length)).toEqual([20, 20, 5]);
    for (const batch of uploadBatches(Array.from({ length: 25 }, (_, index) => largest(index)))) {
      const body = JSON.stringify({ items: batch.map(workoutToWire) });
      expect(new TextEncoder().encode(body).length).toBeLessThanOrEqual(MAX_UPLOAD_BYTES);
    }
  });

  it("accepts a time up to one day ahead", () => {
    const now = 1000;
    const limit = { ...workout(1), finishedAt: now + MAX_CLOCK_SKEW_MS };
    expect(isWithinSkew(limit, now)).toBe(true);
    expect(isWithinSkew({ ...limit, finishedAt: limit.finishedAt + 1 }, now)).toBe(false);
  });
});
