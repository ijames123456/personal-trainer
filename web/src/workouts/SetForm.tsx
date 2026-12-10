import { useId, useRef, useState, type SubmitEvent } from "react";
import { useI18n } from "../i18n/context";
import type { MessageKey } from "../i18n/messages";
import { control, errorText, label, primaryButton } from "../ui/classes";
import type { WorkoutEntry, WorkSet } from "./types";
import { isReps, isWeight, parseWeight, parseWhole } from "./validate";

interface FieldProps {
  name: MessageKey;
  value: string;
  error: boolean;
  errorKey: MessageKey;
  inputMode: "numeric" | "decimal";
  onChange: (value: string) => void;
  ref?: React.Ref<HTMLInputElement>;
}

/**
 * @param props - see FieldProps.
 * @returns a labelled number input with its error.
 */
function NumberField({ name, value, error, errorKey, inputMode, onChange, ref }: Readonly<FieldProps>) {
  const { t } = useI18n();
  // The form repeats once per exercise, so a fixed ID would not be unique.
  const id = useId();
  return (
    <div className="min-w-0 flex-1">
      <label className={label} htmlFor={id}>
        {t(name)}
      </label>
      <input
        id={id}
        ref={ref}
        className={control}
        inputMode={inputMode}
        value={value}
        aria-invalid={error}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
      {error && (
        <output id={`${id}-error`} className={errorText}>
          {t(errorKey)}
        </output>
      )}
    </div>
  );
}

interface Props {
  entry: WorkoutEntry;
  onAdd: (set: WorkSet) => void;
}

/**
 * Logs one set. The inputs keep their text after a set, because the next one is
 * usually the same.
 * @param props - see Props.
 * @returns the form.
 */
export function SetForm({ entry, onAdd }: Readonly<Props>) {
  const { t } = useI18n();
  const last = entry.sets.at(-1);
  // The initial value of useState counts only on the first render of this key.
  const [reps, setReps] = useState(() => String(last?.reps ?? entry.target?.repsMin ?? ""));
  const [weight, setWeight] = useState(() => String(last?.weightKg ?? ""));
  const [errors, setErrors] = useState({ reps: false, weight: false });
  const repsInput = useRef<HTMLInputElement>(null);

  /**
   * @param event - the submit; the page must not reload.
   */
  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const set = { reps: parseWhole(reps), weightKg: parseWeight(weight), loggedAt: Date.now() };
    const bad = { reps: !isReps(set.reps), weight: !isWeight(set.weightKg) };
    setErrors(bad);
    if (bad.reps || bad.weight) return;
    onAdd(set);
    repsInput.current?.focus();
  }

  return (
    <form className="mt-3 flex flex-col gap-2" noValidate onSubmit={handleSubmit}>
      <div className="flex gap-2">
        <NumberField
          ref={repsInput}
          name="workout.reps"
          value={reps}
          error={errors.reps}
          errorKey="workout.badReps"
          inputMode="numeric"
          onChange={setReps}
        />
        <NumberField
          name="workout.weight"
          value={weight}
          error={errors.weight}
          errorKey="workout.badWeight"
          inputMode="decimal"
          onChange={setWeight}
        />
      </div>
      <button type="submit" className={primaryButton}>
        {t("workout.addSet")}
      </button>
    </form>
  );
}
