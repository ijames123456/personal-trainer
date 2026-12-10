import { useId, useState } from "react";
import { MUSCLE_GROUPS, type Exercise, type MuscleGroup } from "../exercises/types";
import { useI18n } from "../i18n/context";
import { control, errorText, label, secondaryButton } from "../ui/classes";
import type { Exercises } from "./useExercises";

interface Props {
  exercises: Exercises;
  onPick: (exercise: { exerciseId: string; exerciseName: string }) => void;
}

/**
 * @param props - the group and its exercises.
 * @returns the group's options, or nothing when it has none.
 */
function Group({ group, exercises }: Readonly<{ group: MuscleGroup; exercises: readonly Exercise[] }>) {
  const { t } = useI18n();
  const items = exercises.filter((exercise) => exercise.group === group);
  if (items.length === 0) return null;
  return (
    <optgroup label={t(`group.${group}`)}>
      {items.map((exercise) => (
        <option key={exercise.id} value={exercise.id}>
          {exercise.name}
        </option>
      ))}
    </optgroup>
  );
}

/**
 * Picks one of the exercises saved on this device.
 * @param props - see Props.
 * @returns the select with its button, or why there is nothing to pick.
 */
export function ExercisePicker({ exercises, onPick }: Readonly<Props>) {
  const { t } = useI18n();
  const id = useId();
  const [chosen, setChosen] = useState("");
  if (exercises === undefined) return null;
  if (exercises === "failed") return <output className={errorText}>{t("workout.exercisesFailed")}</output>;
  if (exercises.length === 0) return <p className="text-sm text-muted">{t("workout.noExercises")}</p>;

  /** Adds the chosen exercise and empties the select. */
  function handleAdd() {
    const exercise = typeof exercises === "object" ? exercises.find((item) => item.id === chosen) : undefined;
    if (exercise === undefined) return;
    onPick({ exerciseId: exercise.id, exerciseName: exercise.name });
    setChosen("");
  }

  return (
    <div className="flex flex-col gap-2">
      <div>
        <label className={label} htmlFor={id}>
          {t("workout.pick")}
        </label>
        <select
          id={id}
          className={control}
          value={chosen}
          onChange={(event) => {
            setChosen(event.target.value);
          }}
        >
          <option value="">{t("form.choose")}</option>
          {MUSCLE_GROUPS.map((group) => (
            <Group key={group} group={group} exercises={exercises} />
          ))}
        </select>
      </div>
      <button type="button" className={secondaryButton} disabled={chosen === ""} onClick={handleAdd}>
        {t("workout.addExercise")}
      </button>
    </div>
  );
}
