import { useId, useState } from "react";
import { useI18n } from "../i18n/context";
import { dateLocale } from "../i18n/language";
import { card, control, heading, label, primaryButton, secondaryButton } from "../ui/classes";
import type { Program, Workout } from "./types";
import type { Loaded } from "./useWorkout";
import { summary } from "./workout";

/**
 * @param props - the programs and the start action.
 * @returns the program select with its button, or nothing without programs.
 */
function FromProgram({
  programs,
  onStart,
}: Readonly<{ programs: readonly Program[]; onStart: (program: Program) => void }>) {
  const { t } = useI18n();
  const id = useId();
  const [chosen, setChosen] = useState("");
  if (programs.length === 0) return null;
  const program = programs.find((item) => item.id === chosen);
  return (
    <div className="flex flex-col gap-2">
      <div>
        <label className={label} htmlFor={id}>
          {t("workout.program")}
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
          {programs.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </div>
      <button
        type="button"
        className={secondaryButton}
        disabled={program === undefined}
        onClick={() => {
          if (program !== undefined) onStart(program);
        }}
      >
        {t("workout.startProgram")}
      </button>
    </div>
  );
}

/**
 * @param props - the finished workouts, newest first.
 * @returns the list without any weight or rep.
 */
function History({ history }: Readonly<{ history: readonly Workout[] }>) {
  const { t, language } = useI18n();
  const format = new Intl.DateTimeFormat(dateLocale(language), { dateStyle: "medium", timeStyle: "short" });
  return (
    <section className={card}>
      <h3 className={heading}>{t("workout.history")}</h3>
      {history.length === 0 ? (
        <p className="text-muted">{t("workout.historyEmpty")}</p>
      ) : (
        <ul className="divide-y divide-line">
          {history.map((workout) => (
            <li key={workout.id} className="py-2 text-sm wrap-anywhere">
              {t("workout.summary", { date: format.format(workout.startedAt), ...summary(workout) })}
              {workout.programName === undefined ? "" : ` · ${workout.programName}`}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Shown when no workout is in progress.
 * @param props - the loaded data and the start action.
 * @returns the ways to start, then the history.
 */
export function StartWorkout({
  data,
  onStart,
}: Readonly<{ data: Loaded; onStart: (program?: Program) => void }>) {
  const { t } = useI18n();
  return (
    <>
      <button
        type="button"
        className={primaryButton}
        onClick={() => {
          onStart();
        }}
      >
        {t("workout.start")}
      </button>
      <FromProgram programs={data.programs} onStart={onStart} />
      <History history={data.history} />
    </>
  );
}
