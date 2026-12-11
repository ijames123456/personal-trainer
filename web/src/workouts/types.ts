// Workouts and programs are personal data: never log them. Metric only.

/** One performed set. Not called `Set`: that would shadow the built-in. */
export interface WorkSet {
  reps: number;
  /** 0 means bodyweight. */
  weightKg: number;
  loggedAt: number;
}

/** What a program asks for. */
export interface Target {
  sets: number;
  repsMin: number;
  repsMax: number;
}

/** An exercise as the user picked it. The name is copied, so history stays readable. */
export interface ExerciseRef {
  exerciseId: string;
  exerciseName: string;
}

/** One exercise inside a workout. `key` is its React key and never changes. */
export interface WorkoutEntry extends ExerciseRef {
  key: string;
  target?: Target;
  sets: WorkSet[];
}

/** One training session. `finishedAt` is null while it is in progress. */
export interface Workout {
  id: string;
  startedAt: number;
  finishedAt: number | null;
  programId?: string;
  programName?: string;
  entries: WorkoutEntry[];
}

/** One exercise of a program. */
export interface PlannedExercise extends ExerciseRef {
  key: string;
  target: Target;
}

/** A named template of planned exercises. */
export interface Program {
  id: string;
  name: string;
  items: PlannedExercise[];
  updatedAt: number;
}

/** A program deleted here. The account is told, so another device deletes it too. */
export interface DeletedProgram {
  id: string;
  updatedAt: number;
}
