import { useContext, useState, type SubmitEvent } from "react";
import { useI18n } from "../i18n/context";
import { errorKey } from "../i18n/errors";
import type { MessageKey } from "../i18n/messages";
import { control, errorText, label, primaryButton, secondaryButton } from "../ui/classes";
import { OpenAccountContext } from "../ui/openAccount";
import { newId } from "../workouts/ids";
import { createExercise } from "./api";
import { MUSCLE_GROUPS, type Exercise } from "./types";
import { MAX_NAME_LENGTH, goTrim, validateNewExercise, type FieldErrors } from "./validate";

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
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [group, setGroup] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<MessageKey | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const openAccount = useContext(OpenAccountContext);
  // One ID for one content: a retry after a lost answer is then the same
  // exercise, while a changed name or group is a new one.
  const [id, setId] = useState(() => newId("e"));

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
    const result = await createExercise({ id, name: goTrim(name), group });
    setBusy(false);
    if (result.ok) {
      setName("");
      setId(newId("e"));
      onCreated(result.data);
      return;
    }
    if (result.error.code === "validation" && (result.error.field === "name" || result.error.field === "group")) {
      setErrors({ [result.error.field]: result.error.field === "name" ? "name.rejected" : "group.unknown" });
      return;
    }
    // The generic text of `conflict` is about usernames.
    if (result.error.code === "conflict") {
      setId(newId("e"));
      setFormError("form.idConflict");
      return;
    }
    // "Sign in again" would be wrong for someone who never had an account.
    setFormError(result.error.code === "unauthorized" ? "form.needAccount" : errorKey(result.error));
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-col gap-3">
      <div>
        <label htmlFor="exercise-name" className={label}>
          {t("form.name")}
        </label>
        <input
          id="exercise-name"
          className={control}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setId(newId("e"));
          }}
          aria-invalid={errors.name !== undefined}
          aria-describedby={errors.name === undefined ? undefined : "exercise-name-error"}
        />
        {errors.name !== undefined && (
          <output id="exercise-name-error" className={errorText}>
            {t(errors.name, { max: MAX_NAME_LENGTH })}
          </output>
        )}
      </div>
      <div>
        <label htmlFor="exercise-group" className={label}>
          {t("form.group")}
        </label>
        <select
          id="exercise-group"
          className={control}
          value={group}
          onChange={(e) => {
            setGroup(e.target.value);
            setId(newId("e"));
          }}
          aria-invalid={errors.group !== undefined}
          aria-describedby={errors.group === undefined ? undefined : "exercise-group-error"}
        >
          <option value="">{t("form.choose")}</option>
          {MUSCLE_GROUPS.map((g) => (
            <option key={g} value={g}>
              {t(`group.${g}`)}
            </option>
          ))}
        </select>
        {errors.group !== undefined && (
          <output id="exercise-group-error" className={errorText}>
            {t(errors.group)}
          </output>
        )}
      </div>
      <button type="submit" disabled={busy} className={primaryButton}>
        {t("form.submit")}
      </button>
      {formError !== undefined && <output className={errorText}>{t(formError)}</output>}
      {formError === "form.needAccount" && openAccount !== undefined && (
        <button type="button" className={secondaryButton} onClick={openAccount}>
          {t("form.openAccount")}
        </button>
      )}
    </form>
  );
}
