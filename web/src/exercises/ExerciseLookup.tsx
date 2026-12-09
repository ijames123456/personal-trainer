import { useState, type SubmitEvent } from "react";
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
 * A badly shaped ID is refused here without a request.
 */
export function ExerciseLookup() {
  const [id, setId] = useState("");
  const [found, setFound] = useState<Exercise | undefined>(undefined);
  const [message, setMessage] = useState<string | undefined>(undefined);

  /**
   * Checks the ID shape, then asks the server.
   * @param event - the submit event of the form.
   */
  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setFound(undefined);
    setMessage(undefined);
    const wanted = id.trim();
    if (!isExerciseId(wanted)) {
      setMessage("That ID is not valid.");
      return;
    }
    const result = await getExercise(wanted);
    if (result.ok) setFound(result.data);
    else setMessage(lookupMessage(result.error));
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate>
      <label htmlFor="lookup-id">Exercise ID</label>
      <input
        id="lookup-id"
        value={id}
        onChange={(e) => {
          setId(e.target.value);
        }}
      />
      <button type="submit">Load exercise</button>
      {message !== undefined && <output className="block">{message}</output>}
      {found !== undefined && (
        <p>
          {found.name} ({found.group})
        </p>
      )}
    </form>
  );
}
