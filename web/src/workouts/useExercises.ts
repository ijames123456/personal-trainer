import { useEffect, useState } from "react";
import type { Exercise } from "../exercises/types";

/** Reads exercises from somewhere, so tests can use a fake. */
export type LoadExercises = () => Promise<Exercise[]>;

/** undefined while loading; "failed" is not the same as an empty device. */
export type Exercises = readonly Exercise[] | "failed" | undefined;

/**
 * @param shown - what is on screen now.
 * @param more - newly read exercises; they win over an older copy.
 * @returns both together, one per ID, by name.
 */
function merge(shown: Exercises, more: readonly Exercise[]): Exercises {
  const known = typeof shown === "object" ? shown : [];
  const byId = new Map([...known, ...more].map((exercise) => [exercise.id, exercise]));
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Shows the device copy at once, then adds what a refresh brings. The two run
 * side by side: without internet the refresh waits for its time limit.
 * @param load - reads the device; must keep its identity between renders.
 * @param refresh - asks the server; must keep its identity too.
 * @returns the exercises, or why there are none yet.
 */
export function useExercises(load: LoadExercises, refresh?: LoadExercises): Exercises {
  const [exercises, setExercises] = useState<Exercises>();

  useEffect(() => {
    let ignore = false;
    load().then(
      (all) => {
        if (!ignore) setExercises((shown) => merge(shown, all));
      },
      () => {
        // A refresh that already answered is better than an error.
        if (!ignore) setExercises((shown) => shown ?? "failed");
      },
    );
    refresh?.().then(
      (all) => {
        if (!ignore && all.length > 0) setExercises((shown) => merge(shown, all));
      },
      // The device copy stays on screen.
      () => undefined,
    );
    return () => {
      ignore = true;
    };
  }, [load, refresh]);

  return exercises;
}
