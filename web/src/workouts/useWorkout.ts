// The state of the workout screen. A custom hook is a function that uses other
// hooks: it keeps loading and saving out of the component that draws.
import { useEffect, useState } from "react";
import type { WorkoutStore } from "./store";
import type { Program, Workout } from "./types";
import { finishWorkout, startFromProgram, startWorkout } from "./workout";

const SHOWN = 10;

/** What the screen holds once loaded. */
export interface Loaded {
  current: Workout | undefined;
  history: Workout[];
  programs: Program[];
}

export interface WorkoutState {
  /** undefined while loading, "failed" when the device cannot be read. */
  data: Loaded | "failed" | undefined;
  saveFailed: boolean;
  /** The asked program was not started, because another workout is in progress. */
  refused: boolean;
  start: (program?: Program) => void;
  change: (next: Workout) => void;
  finish: () => void;
  discard: () => void;
}

/**
 * @param store - the device.
 * @returns the workout in progress, the newest finished ones and the programs.
 */
async function load(store: WorkoutStore): Promise<Loaded> {
  // One more than shown: the newest may be the one in progress.
  const [recent, programs] = await Promise.all([store.recent(SHOWN + 1), store.programs()]);
  const [first] = recent;
  const current = first?.finishedAt === null ? first : undefined;
  const history = recent.filter((workout) => workout.finishedAt !== null).slice(0, SHOWN);
  return { current, history, programs };
}

/**
 * @param data - what was loaded.
 * @param program - the template, or undefined for an empty workout.
 * @returns a new workout in progress.
 */
function newWorkout(data: Loaded, program: Program | undefined): Workout {
  const newest = data.history[0]?.startedAt ?? 0;
  return program === undefined
    ? startWorkout(Date.now(), newest)
    : startFromProgram(program, Date.now(), newest);
}

/**
 * Every change is shown at once and written at once, so a reload loses nothing.
 * @param store - the device; it keeps the writes in order.
 * @param startWith - a program to start as soon as nothing is in progress.
 * @param onFinished - called after a finished workout is stored.
 * @returns the state and the actions.
 */
export function useWorkout(store: WorkoutStore, startWith?: Program, onFinished?: () => void): WorkoutState {
  const [data, setData] = useState<Loaded | "failed">();
  const [saveFailed, setSaveFailed] = useState(false);
  const [refused, setRefused] = useState(false);

  /**
   * @param write - the storage work of one change.
   * @param stored - called when it succeeded.
   */
  function persist(write: Promise<void>, stored?: () => void) {
    write.then(
      () => {
        setSaveFailed(false);
        stored?.();
      },
      () => {
        setSaveFailed(true);
      },
    );
  }

  useEffect(() => {
    let ignore = false;
    load(store).then(
      (loaded) => {
        // StrictMode runs this twice; only the live run may start a workout.
        if (ignore) return;
        if (startWith === undefined || loaded.current !== undefined) {
          // Decided once, at load: a later workout is not a refusal.
          setRefused(startWith !== undefined && loaded.current?.programId !== startWith.id);
          setData(loaded);
          return;
        }
        setRefused(false);
        const current = newWorkout(loaded, startWith);
        setData({ ...loaded, current });
        persist(store.saveWorkout(current));
      },
      () => {
        if (!ignore) setData("failed");
      },
    );
    return () => {
      ignore = true;
    };
  }, [store, startWith]);

  const loaded = data === "failed" ? undefined : data;

  /**
   * @param next - the workout after the change.
   */
  function change(next: Workout) {
    if (loaded === undefined) return;
    setData({ ...loaded, current: next });
    persist(store.saveWorkout(next));
  }

  return {
    data,
    saveFailed,
    refused,
    change,
    start: (program) => {
      if (loaded !== undefined && loaded.current === undefined) change(newWorkout(loaded, program));
    },
    finish: () => {
      if (loaded?.current === undefined) return;
      const done = finishWorkout(loaded.current, Date.now());
      if (done === undefined) return;
      setRefused(false);
      setData({ ...loaded, current: undefined, history: [done, ...loaded.history].slice(0, SHOWN) });
      persist(store.saveWorkout(done), onFinished);
    },
    discard: () => {
      if (loaded?.current === undefined) return;
      setRefused(false);
      persist(store.deleteWorkout(loaded.current.id));
      setData({ ...loaded, current: undefined });
    },
  };
}
