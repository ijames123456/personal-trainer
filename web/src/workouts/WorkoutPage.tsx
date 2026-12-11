import { useEffect, useRef, useState } from "react";
import { loadAllGroups } from "../exercises/allGroups";
import { readAllExercises } from "../exercises/savedLists";
import { useI18n } from "../i18n/context";
import { errorText, secondaryButton } from "../ui/classes";
import { CurrentWorkout } from "./CurrentWorkout";
import { StartWorkout } from "./StartWorkout";
import { indexedDbWorkoutStore, type WorkoutStore } from "./store";
import type { Program } from "./types";
import { useExercises, type LoadExercises } from "./useExercises";
import { useWorkout } from "./useWorkout";

interface Props {
  onBack: () => void;
  /** Called after a finished workout is stored. */
  onFinished?: (() => void) | undefined;
  /** Start this program at once, from the programs screen. */
  startWith?: Program | undefined;
  /** Replaced in tests. */
  store?: WorkoutStore;
  /** Replaced in tests. */
  loadExercises?: LoadExercises;
}

/**
 * Logs workouts. Everything stays on the device.
 * @param props - see Props.
 * @returns the workout screen.
 */
export function WorkoutPage(props: Readonly<Props>) {
  const { t } = useI18n();
  const [store] = useState(() => props.store ?? indexedDbWorkoutStore(indexedDB));
  const [loadExercises] = useState(() => props.loadExercises ?? (() => readAllExercises(indexedDB)));
  // A test that fakes the device must not reach the network.
  const [refresh] = useState(() => (props.loadExercises === undefined ? (signal: AbortSignal) => loadAllGroups(signal) : undefined));
  const exercises = useExercises(loadExercises, refresh);
  const state = useWorkout(store, props.startWith, props.onFinished);
  const { data } = state;
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    title.current?.focus();
  }, []);

  return (
    <div className="mx-auto flex max-w-md flex-col gap-3 p-4">
      <button type="button" className={secondaryButton} onClick={props.onBack}>
        {t("nav.back")}
      </button>
      <h2 className="text-3xl font-bold" ref={title} tabIndex={-1}>
        {t("workout.heading")}
      </h2>
      {data === "failed" && <output className={errorText}>{t("workout.cannotRead")}</output>}
      {state.saveFailed && <output className={errorText}>{t("workout.cannotSave")}</output>}
      {state.refused && <output className={errorText}>{t("workout.busy")}</output>}
      {typeof data === "object" &&
        (data.current === undefined ? (
          <StartWorkout data={data} onStart={state.start} />
        ) : (
          <CurrentWorkout workout={data.current} state={state} store={store} exercises={exercises} />
        ))}
      <p className="text-sm text-muted">{t("workout.privacy")}</p>
    </div>
  );
}
