// Pure changes of a workout. Every function returns a new object and leaves its
// input alone: React sees a change only when the reference changes. `now` is an
// argument, so the domain never reads the clock.
import { newId } from "./ids";
import type { ExerciseRef, Program, Workout, WorkoutEntry, WorkSet } from "./types";
import { isReps, isWeight, MAX_ENTRIES, MAX_SETS } from "./validate";

/**
 * @param now - the time of starting, in milliseconds.
 * @param newest - start time of the newest stored workout. The new one is
 *   always later, even if the device clock went back, so "newest first" finds
 *   the workout in progress.
 * @returns an empty workout in progress.
 */
export function startWorkout(now: number, newest = 0): Workout {
  return { id: newId("w"), startedAt: Math.max(now, newest + 1), finishedAt: null, entries: [] };
}

/**
 * @param program - the template; its names and targets are copied.
 * @param now - the time of starting.
 * @param newest - see startWorkout.
 * @returns a workout in progress with one empty entry per planned exercise.
 */
export function startFromProgram(program: Program, now: number, newest = 0): Workout {
  const entries = program.items.map(({ exerciseId, exerciseName, target }) => ({
    key: newId("k"),
    exerciseId,
    exerciseName,
    target: { ...target },
    sets: [],
  }));
  return { ...startWorkout(now, newest), programId: program.id, programName: program.name, entries };
}

/**
 * @param workout - the workout.
 * @param exercise - what was picked.
 * @returns the workout with one more entry, or unchanged when it is full.
 */
export function addEntry(workout: Workout, { exerciseId, exerciseName }: ExerciseRef): Workout {
  if (workout.entries.length >= MAX_ENTRIES) return workout;
  const entry: WorkoutEntry = { key: newId("k"), exerciseId, exerciseName, sets: [] };
  return { ...workout, entries: [...workout.entries, entry] };
}

/**
 * @param workout - the workout.
 * @param key - the entry to change.
 * @param change - makes the new sets from the old ones.
 * @returns a copy in which only that entry is new.
 */
function changeSets(workout: Workout, key: string, change: (sets: WorkSet[]) => WorkSet[]): Workout {
  const entries = workout.entries.map((entry) => (entry.key === key ? { ...entry, sets: change(entry.sets) } : entry));
  return { ...workout, entries };
}

/**
 * @param workout - the workout.
 * @param key - the entry.
 * @param set - the performed set.
 * @returns the workout with the set, or unchanged for a bad set or a full entry.
 */
export function addSet(workout: Workout, key: string, set: WorkSet): Workout {
  if (!isReps(set.reps) || !isWeight(set.weightKg)) return workout;
  return changeSets(workout, key, (sets) => (sets.length >= MAX_SETS ? sets : [...sets, set]));
}

/**
 * @param workout - the workout.
 * @param key - the entry.
 * @returns the workout without that entry's last set.
 */
export function removeLastSet(workout: Workout, key: string): Workout {
  return changeSets(workout, key, (sets) => sets.slice(0, -1));
}

/**
 * @param workout - the workout.
 * @returns the number of exercises with a set, and the number of sets.
 */
export function summary(workout: Workout): { exercises: number; sets: number } {
  const done = workout.entries.filter((entry) => entry.sets.length > 0);
  return { exercises: done.length, sets: done.reduce((total, entry) => total + entry.sets.length, 0) };
}

/**
 * @param workout - a workout in progress.
 * @param now - the time of finishing.
 * @returns the finished workout without empty entries, or undefined when
 *   there is no set at all.
 */
export function finishWorkout(workout: Workout, now: number): Workout | undefined {
  if (summary(workout).sets === 0) return undefined;
  const entries = workout.entries.filter((entry) => entry.sets.length > 0);
  return { ...workout, entries, finishedAt: Math.max(now, workout.startedAt) };
}
