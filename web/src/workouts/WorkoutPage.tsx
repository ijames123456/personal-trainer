import { useEffect, useRef, useState } from "react";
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
  const exercises = useExercises(loadExercises);
  const state = useWorkout(store, props.startWith);
  const { data } = state;
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    title.current?.focus();
  }, []);

  const busy = props.startWith !== undefined && typeof data === "object" && data.current !== undefined;

  return (
    <div className="mx-auto flex max-w-md flex-col gap-3 p-4">
      <button type="button" className={secondaryButton} onClick={props.onBack}>
        {t("nav.back")}
      </button>
      <h2 className="text-2xl font-bold" ref={title} tabIndex={-1}>
        {t("workout.heading")}
      </h2>
      {data === "failed" && <output className={errorText}>{t("workout.cannotRead")}</output>}
      {state.saveFailed && <output className={errorText}>{t("workout.cannotSave")}</output>}
      {/* The program asked for is the one running when its name matches. */}
      {busy && data.current?.programId !== props.startWith.id && (
        <output className={errorText}>{t("workout.busy")}</output>
      )}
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
