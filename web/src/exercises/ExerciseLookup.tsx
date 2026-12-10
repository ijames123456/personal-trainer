import { useState, type SubmitEvent } from "react";
import { control, errorText, label, primaryButton } from "../ui/classes";
import { getExercise } from "./api";
import type { ApiError, Exercise } from "./types";
import { isExerciseId } from "./validate";

/**
 * Turns an API error into text for this box. `not_found` and `validation`
 * are different situations for the user, so each has its own wording.
 * @param error - the error from getExercise.
 * @returns a short message.
 */
function lookupMessage(error: ApiError): string {
  if (error.code === "not_found") return "No exercise with that ID.";
  if (error.code === "validation") return "That ID is not valid.";
  return error.message;
}

/**
 * Box that loads one exercise by ID (GET /exercises/{id}).
 * A badly shaped ID is refused here without a request. While a request is
 * running the button is disabled, so an old answer cannot overwrite a newer one.
 * @returns the form.
 */
export function ExerciseLookup() {
  const [id, setId] = useState("");
  const [found, setFound] = useState<Exercise | undefined>(undefined);
  const [message, setMessage] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  /**
   * Checks the ID shape, then asks the server.
   * @param event - the submit event of the form.
   */
  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setFound(undefined);
    setMessage(undefined);
    const wanted = id.trim();
    if (!isExerciseId(wanted)) {
      setMessage("That ID is not valid.");
      return;
    }
    setBusy(true);
    const result = await getExercise(wanted);
    setBusy(false);
    if (result.ok) setFound(result.data);
    else setMessage(lookupMessage(result.error));
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-col gap-3">
      <div>
        <label htmlFor="lookup-id" className={label}>
          Exercise ID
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
        Load exercise
      </button>
      {message !== undefined && <output className={errorText}>{message}</output>}
      {found !== undefined && (
        <p className="wrap-anywhere">
          {found.name} ({found.group})
        </p>
      )}
    </form>
  );
}
