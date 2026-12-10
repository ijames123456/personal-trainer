import { useEffect, useRef } from "react";
import { useI18n } from "../i18n/context";
import { dateLocale } from "../i18n/language";
import { card, heading, primaryButton, secondaryButton } from "../ui/classes";
import { ConfirmButton } from "./ConfirmButton";
import { ExercisePicker } from "./ExercisePicker";
import { LastTime } from "./LastTime";
import { SetForm } from "./SetForm";
import type { WorkoutStore } from "./store";
import type { Workout, WorkoutEntry } from "./types";
import type { WorkoutState } from "./useWorkout";
import type { Exercises } from "./useExercises";
import { MAX_ENTRIES, MAX_SETS } from "./validate";
import { addEntry, addSet, removeLastSet, summary } from "./workout";

interface EntryProps {
  entry: WorkoutEntry;
  workout: Workout;
  store: WorkoutStore;
  onChange: (next: Workout) => void;
}

/**
 * @param props - see EntryProps.
 * @returns one exercise with its sets and the form for the next one.
 */
function EntryCard({ entry, workout, store, onChange }: Readonly<EntryProps>) {
  const { t } = useI18n();
  const { target } = entry;
  const title = useRef<HTMLHeadingElement>(null);
  const count = entry.sets.length;
  const previousCount = useRef(count);

  // The last allowed set removes the form, and removing the only set removes
  // its button. When that drops the focus, keep it on this exercise. Only then:
  // Safari does not focus a tapped button, so `body` alone proves nothing.
  useEffect(() => {
    if (previousCount.current === count) return;
    previousCount.current = count;
    const removed = count === 0 || count === MAX_SETS;
    if (removed && document.activeElement === document.body) title.current?.focus();
  }, [count]);

  return (
    <section className={card}>
      <h3 className="font-semibold wrap-anywhere" ref={title} tabIndex={-1}>
        {entry.exerciseName}
      </h3>
      {target !== undefined && (
        <p className="text-sm text-muted">
          {t("workout.target", { sets: target.sets, min: target.repsMin, max: target.repsMax })}
        </p>
      )}
      <LastTime store={store} exerciseId={entry.exerciseId} />
      <ol className="mt-2">
        {entry.sets.map((set, index) => (
          // Sets are only added and removed at the end, so the index is stable.
          <li key={index}>{t("workout.set", { n: index + 1, reps: set.reps, kg: set.weightKg })}</li>
        ))}
      </ol>
      {entry.sets.length < MAX_SETS && (
        <SetForm
          entry={entry}
          onAdd={(set) => {
            onChange(addSet(workout, entry.key, set));
          }}
        />
      )}
      {entry.sets.length > 0 && (
        <button
          type="button"
          className={`${secondaryButton} mt-2`}
          onClick={() => {
            onChange(removeLastSet(workout, entry.key));
          }}
        >
          {t("workout.removeSet")}
        </button>
      )}
    </section>
  );
}

interface Props {
  workout: Workout;
  state: WorkoutState;
  store: WorkoutStore;
  exercises: Exercises;
}

/**
 * The workout in progress.
 * @param props - see Props.
 * @returns the entries, the picker and the two ways to end.
 */
export function CurrentWorkout({ workout, state, store, exercises }: Readonly<Props>) {
  const { t, language } = useI18n();
  const started = new Intl.DateTimeFormat(dateLocale(language), { dateStyle: "medium", timeStyle: "short" });
  const noSet = summary(workout).sets === 0;
  return (
    <>
      <p className="text-sm text-muted">
        {t("workout.started", { date: started.format(workout.startedAt) })}
        {workout.programName === undefined ? "" : ` · ${workout.programName}`}
      </p>
      {/* A stable key: with an index, typed text would move to another exercise. */}
      {workout.entries.map((entry) => (
        <EntryCard key={entry.key} entry={entry} workout={workout} store={store} onChange={state.change} />
      ))}
      <section className={card}>
        <h3 className={heading}>{t("workout.addExercise")}</h3>
        {workout.entries.length < MAX_ENTRIES ? (
          <ExercisePicker
            exercises={exercises}
            onPick={(exercise) => {
              state.change(addEntry(workout, exercise));
            }}
          />
        ) : (
          <p className="text-sm text-muted">{t("workout.full")}</p>
        )}
      </section>
      {noSet && <p className="text-sm text-muted">{t("workout.finishHint")}</p>}
      <button type="button" className={primaryButton} disabled={noSet} onClick={state.finish}>
        {t("workout.finish")}
      </button>
      <ConfirmButton start="workout.discard" confirm="workout.discardConfirm" onConfirm={state.discard} />
    </>
  );
}
