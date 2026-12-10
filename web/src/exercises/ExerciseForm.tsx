import { useState, type SubmitEvent } from "react";
import { control, errorText, label, primaryButton } from "../ui/classes";
import { createExercise } from "./api";
import { MUSCLE_GROUPS, type Exercise } from "./types";
import { goTrim, validateNewExercise, type FieldErrors } from "./validate";

interface Props {
  /** Called once after the server accepted the new exercise. */
  onCreated: (exercise: Exercise) => void;
}

/**
 * Form to create an exercise. Inputs are controlled: React state is the single
 * source of truth and every keystroke goes through onChange.
 * @param props - see Props.
 * @returns the form.
 */
export function ExerciseForm({ onCreated }: Readonly<Props>) {
  const [name, setName] = useState("");
  const [group, setGroup] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  /**
   * Validates locally, then posts. A local error means no request is sent.
   * A server `validation` error is shown under its field; anything else goes
   * to the form-level message.
   * @param event - the submit event of the form.
   */
  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(undefined);
    const found = validateNewExercise({ name, group });
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    const result = await createExercise({ name: goTrim(name), group });
    setBusy(false);
    if (result.ok) {
      setName("");
      onCreated(result.data);
      return;
    }
    if (result.error.code === "validation" && (result.error.field === "name" || result.error.field === "group")) {
      setErrors({ [result.error.field]: result.error.message });
      return;
    }
    setFormError(result.error.message);
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-col gap-3">
      <div>
        <label htmlFor="exercise-name" className={label}>
          Name
        </label>
        <input
          id="exercise-name"
          className={control}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
          aria-invalid={errors.name !== undefined}
          aria-describedby={errors.name === undefined ? undefined : "exercise-name-error"}
        />
        {errors.name !== undefined && (
          <output id="exercise-name-error" className={errorText}>
            {errors.name}
          </output>
        )}
      </div>
      <div>
        <label htmlFor="exercise-group" className={label}>
          Group
        </label>
        <select
          id="exercise-group"
          className={`${control} capitalize`}
          value={group}
          onChange={(e) => {
            setGroup(e.target.value);
          }}
          aria-invalid={errors.group !== undefined}
          aria-describedby={errors.group === undefined ? undefined : "exercise-group-error"}
        >
          <option value="">Choose…</option>
          {MUSCLE_GROUPS.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
        {errors.group !== undefined && (
          <output id="exercise-group-error" className={errorText}>
            {errors.group}
          </output>
        )}
      </div>
      <button type="submit" disabled={busy} className={primaryButton}>
        Add exercise
      </button>
      {formError !== undefined && <output className={errorText}>{formError}</output>}
    </form>
  );
}
