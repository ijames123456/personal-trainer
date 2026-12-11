// Synthetic training data for the sync tests. Never real data.
import type { Program, Workout } from "../workouts/types";
import type { FinishedWorkout } from "./trainingWire";

/**
 * @param n - a small number.
 * @returns 32 hex digits that name it.
 */
function hex(n: number): string {
  return n.toString(16).padStart(32, "0");
}

export const workoutId = (n: number) => `w_${hex(n)}`;
export const programId = (n: number) => `p_${hex(n)}`;
export const exerciseId = (n: number) => `e_${hex(n)}`;
export const keyId = (n: number) => `k_${hex(n)}`;

/**
 * @param n - names the workout and is its start time.
 * @returns a finished workout with one set.
 */
export function workout(n: number): FinishedWorkout {
  return {
    id: workoutId(n),
    startedAt: n,
    finishedAt: n + 1,
    entries: [
      {
        key: keyId(1),
        exerciseId: exerciseId(1),
        exerciseName: "Squat",
        sets: [{ reps: 8, weightKg: 60, loggedAt: n }],
      },
    ],
  };
}

/**
 * @param n - names the workout and is its start time.
 * @returns a workout still in progress.
 */
export function inProgress(n: number): Workout {
  return { ...workout(n), finishedAt: null };
}

/**
 * @param updatedAt - when it was saved.
 * @param name - tells copies apart.
 * @returns program number 1.
 */
export function program(updatedAt: number, name = "A"): Program {
  return {
    id: programId(1),
    name,
    updatedAt,
    items: [
      { key: keyId(2), exerciseId: exerciseId(1), exerciseName: "Squat", target: { sets: 3, repsMin: 5, repsMax: 8 } },
    ],
  };
}
