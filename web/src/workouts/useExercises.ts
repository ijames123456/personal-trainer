import { useEffect, useState } from "react";
import type { Exercise } from "../exercises/types";

/** Reads the exercises saved on this device, so tests can use a fake. */
export type LoadExercises = () => Promise<Exercise[]>;

/** undefined while loading; "failed" is not the same as an empty device. */
export type Exercises = readonly Exercise[] | "failed" | undefined;

/**
 * @param load - must keep its identity between renders.
 * @returns the exercises, or why there are none yet.
 */
export function useExercises(load: LoadExercises): Exercises {
  const [exercises, setExercises] = useState<Exercises>();

  useEffect(() => {
    let ignore = false;
    load().then(
      (all) => {
        if (!ignore) setExercises(all);
      },
      () => {
        if (!ignore) setExercises("failed");
      },
    );
    return () => {
      ignore = true;
    };
  }, [load]);

  return exercises;
}
