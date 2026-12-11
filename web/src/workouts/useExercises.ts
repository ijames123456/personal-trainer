import { useEffect, useState } from "react";
import type { Exercise } from "../exercises/types";

/** Reads exercises from somewhere, so tests can use a fake. */
export type LoadExercises = () => Promise<Exercise[]>;

/** Asks the server; the signal stops it when the screen is left. */
export type RefreshExercises = (signal: AbortSignal) => Promise<Exercise[]>;

/** undefined while loading; "failed" is not the same as an empty device. */
export type Exercises = readonly Exercise[] | "failed" | undefined;

/**
 * @param older - the copy that loses when both have an ID.
 * @param newer - the copy that wins.
 * @returns both together, one per ID, by name.
 */
function merge(older: Exercises, newer: Exercises): Exercises {
  const all = [older, newer].flatMap((list) => (typeof list === "object" ? list : []));
  const byId = new Map(all.map((exercise) => [exercise.id, exercise]));
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Shows the device copy at once, then adds what a refresh brings. The two run
 * side by side: without internet the refresh waits for its time limit.
 * @param load - reads the device; must keep its identity between renders.
 * @param refresh - asks the server; must keep its identity too.
 * @returns the exercises, or why there are none yet.
 */
export function useExercises(load: LoadExercises, refresh?: RefreshExercises): Exercises {
  const [exercises, setExercises] = useState<Exercises>();

  useEffect(() => {
    let ignore = false;
    const controller = new AbortController();
    load().then(
      (all) => {
        // The server may have answered first: its copy stays on top.
        if (!ignore) setExercises((shown) => merge(all, shown));
      },
      () => {
        // A refresh that already answered is better than an error.
        if (!ignore) setExercises((shown) => shown ?? "failed");
      },
    );
    refresh?.(controller.signal).then(
      (all) => {
        if (!ignore && all.length > 0) setExercises((shown) => merge(shown, all));
      },
      // The device copy stays on screen.
      () => undefined,
    );
    return () => {
      ignore = true;
      controller.abort();
    };
  }, [load, refresh]);

  return exercises;
}
