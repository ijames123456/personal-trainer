import { useEffect, useState } from "react";
import { isAbortError } from "../api/client";
import { useI18n } from "../i18n/context";
import { errorKey } from "../i18n/errors";
import { dateLocale } from "../i18n/language";
import { card, control, errorText, heading, label } from "../ui/classes";
import { ExerciseForm } from "./ExerciseForm";
import { ExerciseList } from "./ExerciseList";
import { ExerciseLookup } from "./ExerciseLookup";
import { loadList, type ListLoad } from "./offline";
import { MUSCLE_GROUPS, isMuscleGroup, type ApiError, type Exercise, type MuscleGroup } from "./types";

/**
 * What the last finished load said, tagged with the group it was for.
 * The tag lets the page ignore an answer that belongs to another group, so
 * the old list or error never shows under a newly chosen group.
 */
type Loaded =
  | { group: MuscleGroup; items: Exercise[]; savedAt: number | undefined; error?: undefined }
  | { group: MuscleGroup; items?: undefined; savedAt?: undefined; error: ApiError };

/**
 * Turns a list result into the state to keep.
 * @param group - the group the request was made for.
 * @param result - the answer from loadList.
 * @returns a Loaded value holding either the items or the error.
 */
function toLoaded(group: MuscleGroup, result: ListLoad): Loaded {
  return result.ok ? { group, items: result.data, savedAt: result.savedAt } : { group, error: result.error };
}

/**
 * Page: pick a group to list, and add new exercises.
 * The list is loaded in an effect (synchronising with the outside world);
 * its cleanup aborts the request, so a slow answer for an old group can never
 * overwrite the list or the error of the new group.
 * @returns the page.
 */
export function ExercisesPage() {
  const { language, t } = useI18n();
  const [group, setGroup] = useState<MuscleGroup>("chest");
  const [loaded, setLoaded] = useState<Loaded | undefined>(undefined);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    loadList(group, controller.signal)
      .then((result) => {
        // Belt and braces: even if an answer slips past the abort, drop it.
        if (controller.signal.aborted) return;
        setLoaded(toLoaded(group, result));
      })
      .catch((cause: unknown) => {
        // An abort is expected (the cleanup below); anything else is a real bug.
        if (!isAbortError(cause)) throw cause;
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

  const current = loaded?.group === group ? loaded : undefined;

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-4">
      <h1 className="text-2xl font-bold">{t("page.title")}</h1>
      <section className={card}>
        <label htmlFor="list-group" className={label}>
          {t("list.group")}
        </label>
        <select
          id="list-group"
          className={control}
          value={group}
          onChange={(e) => {
            if (isMuscleGroup(e.target.value)) setGroup(e.target.value);
          }}
        >
          {MUSCLE_GROUPS.map((g) => (
            <option key={g} value={g}>
              {t(`group.${g}`)}
            </option>
          ))}
        </select>
        {current?.error !== undefined && <output className={errorText}>{t(errorKey(current.error))}</output>}
        {current?.savedAt !== undefined && (
          <output className="mt-3 block text-sm text-muted">
            {t("list.offline", { date: new Date(current.savedAt).toLocaleString(dateLocale(language)) })}
          </output>
        )}
        {current?.items !== undefined && <ExerciseList items={current.items} />}
      </section>
      <section className={card}>
        <h2 className={heading}>{t("form.heading")}</h2>
        <ExerciseForm onCreated={handleCreated} />
      </section>
      <section className={card}>
        <h2 className={heading}>{t("lookup.heading")}</h2>
        <ExerciseLookup />
      </section>
    </main>
  );
}
