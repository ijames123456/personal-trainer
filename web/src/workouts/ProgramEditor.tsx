import { useId, useState, type SubmitEvent } from "react";
import { MAX_NAME_LENGTH } from "../exercises/validate";
import { useI18n } from "../i18n/context";
import type { MessageKey } from "../i18n/messages";
import { card, control, errorText, label, primaryButton, secondaryButton } from "../ui/classes";
import { ExercisePicker } from "./ExercisePicker";
import { newId } from "./ids";
import { buildProgram, fromDraft, moveItem, newItem, toDraft, type ItemDraft } from "./program";
import type { Program } from "./types";
import type { Exercises } from "./useExercises";
import { MAX_ITEMS, programNameError } from "./validate";

const NUMBER_FIELDS = [
  ["sets", "program.sets"],
  ["repsMin", "program.repsMin"],
  ["repsMax", "program.repsMax"],
] as const;

interface RowProps {
  item: ItemDraft;
  showError: boolean;
  onChange: (next: ItemDraft) => void;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
}

/**
 * @param props - see RowProps.
 * @returns one planned exercise with its three numbers.
 */
function ItemRow({ item, showError, onChange, onMove, onRemove }: Readonly<RowProps>) {
  const { t } = useI18n();
  const id = useId();
  const invalid = showError && fromDraft(item) === undefined;
  const name = item.exerciseName;
  return (
    <li className={card}>
      <h4 className="font-semibold wrap-anywhere">{name}</h4>
      <div className="mt-2 flex gap-2">
        {NUMBER_FIELDS.map(([field, key]) => (
          <div key={field} className="min-w-0 flex-1">
            <label className={label} htmlFor={`${id}-${field}`}>
              {t(key)}
            </label>
            <input
              id={`${id}-${field}`}
              className={control}
              inputMode="numeric"
              value={item[field]}
              aria-invalid={invalid}
              aria-describedby={invalid ? `${id}-error` : undefined}
              onChange={(event) => {
                onChange({ ...item, [field]: event.target.value });
              }}
            />
          </div>
        ))}
      </div>
      {invalid && (
        <output id={`${id}-error`} className={errorText}>
          {t("program.badTarget")}
        </output>
      )}
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          className={secondaryButton}
          aria-label={t("program.upName", { name })}
          onClick={() => {
            onMove(-1);
          }}
        >
          {t("program.up")}
        </button>
        <button
          type="button"
          className={secondaryButton}
          aria-label={t("program.downName", { name })}
          onClick={() => {
            onMove(1);
          }}
        >
          {t("program.down")}
        </button>
        <button
          type="button"
          className={secondaryButton}
          aria-label={t("program.removeName", { name })}
          onClick={onRemove}
        >
          {t("program.remove")}
        </button>
      </div>
    </li>
  );
}

interface Props {
  /** undefined for a new program. */
  program: Program | undefined;
  exercises: Exercises;
  onSave: (program: Program) => void;
  onCancel: () => void;
}

/**
 * Edits a program. Nothing is stored until Save.
 * @param props - see Props.
 * @returns the form.
 */
export function ProgramEditor({ program, exercises, onSave, onCancel }: Readonly<Props>) {
  const { t } = useI18n();
  const id = useId();
  // Made once per editor: a double tap on Save then writes one program twice.
  const [programId] = useState(() => program?.id ?? newId("p"));
  const [name, setName] = useState(program?.name ?? "");
  const [items, setItems] = useState<readonly ItemDraft[]>(() => program?.items.map(toDraft) ?? []);
  const [tried, setTried] = useState(false);
  const nameError: MessageKey | undefined = tried ? programNameError(name) : undefined;

  /**
   * @param event - the submit; the page must not reload.
   */
  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setTried(true);
    const built = buildProgram(programId, name, items, Date.now(), program?.updatedAt);
    if (built !== undefined) onSave(built);
  }

  return (
    <form className="flex flex-col gap-3" noValidate onSubmit={handleSubmit}>
      <div>
        <label className={label} htmlFor={id}>
          {t("program.name")}
        </label>
        <input
          id={id}
          className={control}
          value={name}
          aria-invalid={nameError !== undefined}
          aria-describedby={nameError === undefined ? undefined : `${id}-error`}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        {nameError !== undefined && (
          <output id={`${id}-error`} className={errorText}>
            {t(nameError, { max: MAX_NAME_LENGTH })}
          </output>
        )}
      </div>
      <ol className="flex flex-col gap-3">
        {items.map((item, index) => (
          <ItemRow
            key={item.key}
            item={item}
            showError={tried}
            onChange={(next) => {
              setItems(items.with(index, next));
            }}
            onMove={(step) => {
              setItems(moveItem(items, index, step));
            }}
            onRemove={() => {
              setItems(items.filter((other) => other.key !== item.key));
            }}
          />
        ))}
      </ol>
      {items.length < MAX_ITEMS && (
        <ExercisePicker
          exercises={exercises}
          onPick={(exercise) => {
            setItems([...items, newItem(exercise)]);
          }}
        />
      )}
      {tried && items.length === 0 && <output className={errorText}>{t("program.needItem")}</output>}
      <button type="submit" className={primaryButton}>
        {t("program.save")}
      </button>
      <button type="button" className={secondaryButton} onClick={onCancel}>
        {t("inbody.cancel")}
      </button>
    </form>
  );
}
