import { useEffect, useState } from "react";
import { listExercises } from "./api";
import { ExerciseForm } from "./ExerciseForm";
import { ExerciseList } from "./ExerciseList";
import { ExerciseLookup } from "./ExerciseLookup";
import { MUSCLE_GROUPS, isMuscleGroup, type Exercise, type MuscleGroup } from "./types";

/**
 * Page: pick a group to list, and add new exercises.
 * The list is loaded in an effect (synchronising with the outside world);
 * its cleanup aborts the request, so a slow answer for an old group can never
 * overwrite the list of the new group.
 */
export function ExercisesPage() {
  const [group, setGroup] = useState<MuscleGroup>("chest");
  const [items, setItems] = useState<Exercise[]>([]);
  const [error, setError] = useState<string | undefined>(undefined);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listExercises(group, controller.signal)
      .then((result) => {
        if (result.ok) {
          setItems(result.data);
          setError(undefined);
        } else {
          setError(result.error.message);
        }
      })
      .catch(() => {
        // Aborted by the cleanup below: nothing to show.
      });
    return () => {
      controller.abort();
    };
  }, [group, reload]);

  /**
   * Refreshes the list when the new exercise belongs to the group on screen.
   * @param created - the exercise the server just made.
   */
  function handleCreated(created: Exercise) {
    if (created.group === group) setReload((n) => n + 1);
  }

  return (
    <main>
      <h1>Exercises</h1>
      <label htmlFor="list-group">Show group</label>
      <select
        id="list-group"
        value={group}
        onChange={(e) => {
          if (isMuscleGroup(e.target.value)) setGroup(e.target.value);
        }}
      >
        {MUSCLE_GROUPS.map((g) => (
          <option key={g} value={g}>
            {g}
          </option>
        ))}
      </select>
      {error !== undefined && <output className="block">{error}</output>}
      <ExerciseList items={items} />
      <h2>Add exercise</h2>
      <ExerciseForm onCreated={handleCreated} />
      <h2>Find by ID</h2>
      <ExerciseLookup />
    </main>
  );
}
