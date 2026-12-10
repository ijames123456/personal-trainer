// The Exercise of lesson 11: what was done the last time.
import { useEffect, useState } from "react";
import { useI18n } from "../i18n/context";
import type { WorkoutStore } from "./store";
import type { WorkSet } from "./types";

/**
 * @param props - the store and the exercise.
 * @returns one line with last time's sets, or nothing when there is none.
 */
export function LastTime({ store, exerciseId }: Readonly<{ store: WorkoutStore; exerciseId: string }>) {
  const { t } = useI18n();
  const [sets, setSets] = useState<WorkSet[]>();

  useEffect(() => {
    let ignore = false;
    store.lastSets(exerciseId).then(
      (found) => {
        if (!ignore) setSets(found);
      },
      // A hint only: the screen already reports a device that cannot be read.
      () => undefined,
    );
    return () => {
      ignore = true;
    };
  }, [store, exerciseId]);

  if (sets === undefined) return null;
  const list = sets.map(({ reps, weightKg }) => t("workout.short", { reps, kg: weightKg })).join(", ");
  return <p className="text-sm text-muted">{t("workout.lastTime", { sets: list })}</p>;
}
