import { useEffect, useState } from "react";
import type { Exercise } from "../exercises/types";

/** Reads the exercises saved on this device, so tests can use a fake. */
export type LoadExercises = () => Promise<Exercise[]>;

/**
 * @param load - must keep its identity between renders.
 * @returns the exercises; empty while loading and when they cannot be read.
 */
export function useExercises(load: LoadExercises): Exercise[] | undefined {
  const [exercises, setExercises] = useState<Exercise[]>();

  useEffect(() => {
    let ignore = false;
    load().then(
      (all) => {
        if (!ignore) setExercises(all);
      },
      () => {
        if (!ignore) setExercises([]);
      },
    );
    return () => {
      ignore = true;
    };
  }, [load]);

  return exercises;
}
