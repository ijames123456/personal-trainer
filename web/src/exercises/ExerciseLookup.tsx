import { useState, type SubmitEvent } from "react";
import { useI18n } from "../i18n/context";
import { errorKey } from "../i18n/errors";
import type { MessageKey } from "../i18n/messages";
import { control, errorText, label, primaryButton } from "../ui/classes";
import { loadExercise } from "./offline";
import type { ApiError, Exercise } from "./types";
import { isExerciseId } from "./validate";

/**
 * Chooses the text of an API error for this box. `not_found` and `validation`
 * are different situations for the user, so each has its own wording.
 * @param error - the error from loadExercise.
 * @returns the message key.
 */
function lookupMessage(error: ApiError): MessageKey {
  if (error.code === "not_found") return "lookup.notFound";
  if (error.code === "validation") return "lookup.invalid";
  return errorKey(error);
}

/**
 * Box that loads one exercise by ID (GET /exercises/{id}).
 * A badly shaped ID is refused here without a request. While a request is
 * running the button is disabled, so an old answer cannot overwrite a newer one.
 * @returns the form.
 */
export function ExerciseLookup() {
  const { t } = useI18n();
  const [id, setId] = useState("");
  const [found, setFound] = useState<Exercise | undefined>(undefined);
  const [message, setMessage] = useState<MessageKey | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  /**
   * Checks the ID shape, then asks the server.
   * @param event - the submit event of the form.
   */
  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setFound(undefined);
    setMessage(undefined);
    setSaved(false);
    const wanted = id.trim();
    if (!isExerciseId(wanted)) {
      setMessage("lookup.invalid");
      return;
    }
    setBusy(true);
    const result = await loadExercise(wanted);
    setBusy(false);
    if (!result.ok) {
      setMessage(lookupMessage(result.error));
      return;
    }
    setFound(result.data);
    setSaved(result.saved === true);
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-col gap-3">
      <div>
        <label htmlFor="lookup-id" className={label}>
          {t("lookup.id")}
        </label>
        <input
          id="lookup-id"
          className={control}
          value={id}
          readOnly={busy}
          onChange={(e) => {
            setId(e.target.value);
          }}
        />
      </div>
      <button type="submit" disabled={busy} className={primaryButton}>
        {t("lookup.submit")}
      </button>
      {message !== undefined && <output className={errorText}>{t(message)}</output>}
      {found !== undefined && (
        <p className="wrap-anywhere">
          {found.name} ({t(`group.${found.group}`)})
        </p>
      )}
      {saved && <output className="block text-sm text-muted">{t("lookup.offline")}</output>}
    </form>
  );
}
