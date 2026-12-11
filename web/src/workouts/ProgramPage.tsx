import { useEffect, useRef, useState } from "react";
import { loadAllGroups } from "../exercises/allGroups";
import { readAllExercises } from "../exercises/savedLists";
import { useI18n } from "../i18n/context";
import type { MessageKey } from "../i18n/messages";
import { card, errorText, primaryButton, secondaryButton } from "../ui/classes";
import { ConfirmButton } from "./ConfirmButton";
import { ProgramEditor } from "./ProgramEditor";
import { indexedDbWorkoutStore, type WorkoutStore } from "./store";
import type { Program } from "./types";
import { useExercises, type LoadExercises } from "./useExercises";

interface ListProps {
  programs: readonly Program[];
  onStart: (program: Program) => void;
  onEdit: (program: Program) => void;
  onDelete: (program: Program) => void;
}

/**
 * @param props - see ListProps.
 * @returns the programs with their actions.
 */
function ProgramList({ programs, onStart, onEdit, onDelete }: Readonly<ListProps>) {
  const { t } = useI18n();
  if (programs.length === 0) return <p className="text-muted">{t("program.empty")}</p>;
  return (
    <ul className="flex flex-col gap-3">
      {programs.map((program) => (
        <li key={program.id} className={`${card} flex flex-col gap-2`}>
          <h3 className="font-semibold wrap-anywhere">{program.name}</h3>
          <p className="text-sm text-muted">{t("program.count", { count: program.items.length })}</p>
          <button
            type="button"
            className={secondaryButton}
            onClick={() => {
              onStart(program);
            }}
          >
            {t("program.start")}
          </button>
          <button
            type="button"
            className={secondaryButton}
            onClick={() => {
              onEdit(program);
            }}
          >
            {t("profile.edit")}
          </button>
          <ConfirmButton
            start="program.delete"
            confirm="program.deleteConfirm"
            onConfirm={() => {
              onDelete(program);
            }}
          />
        </li>
      ))}
    </ul>
  );
}

interface Props {
  onBack: () => void;
  onStart: (program: Program) => void;
  /** Called after a program was saved or deleted on the device. */
  onChanged?: (() => void) | undefined;
  /** A new number means something outside changed the programs. */
  version?: number | undefined;
  /** Replaced in tests. */
  store?: WorkoutStore;
  /** Replaced in tests. */
  loadExercises?: LoadExercises;
}

/**
 * Lists, edits and deletes training programs.
 * @param props - see Props.
 * @returns the programs screen.
 */
export function ProgramPage(props: Readonly<Props>) {
  const { t } = useI18n();
  const [store] = useState(() => props.store ?? indexedDbWorkoutStore(indexedDB));
  const [loadExercises] = useState(() => props.loadExercises ?? (() => readAllExercises(indexedDB)));
  // A test that fakes the device must not reach the network.
  const [refresh] = useState(() => (props.loadExercises === undefined ? (signal: AbortSignal) => loadAllGroups(signal) : undefined));
  const exercises = useExercises(loadExercises, refresh);
  const [programs, setPrograms] = useState<Program[]>();
  const [error, setError] = useState<MessageKey>();
  // "new" for an empty editor; undefined while the list is shown.
  const [editing, setEditing] = useState<Program | "new">();
  const title = useRef<HTMLHeadingElement>(null);

  // Opening and closing the editor swaps the page: put the focus on its heading.
  useEffect(() => {
    title.current?.focus();
  }, [editing]);

  useEffect(() => {
    let ignore = false;
    store.programs().then(
      (all) => {
        if (!ignore) setPrograms(all);
      },
      () => {
        if (!ignore) setError("workout.cannotRead");
      },
    );
    return () => {
      ignore = true;
    };
  }, [store, props.version]);

  /**
   * Reads again after a write. A failed write leaves the screen as it was.
   * @param write - the storage work.
   */
  function apply(write: Promise<void>) {
    write
      .then(() => store.programs())
      .then(
        (all) => {
          setPrograms(all);
          setError(undefined);
          setEditing(undefined);
          props.onChanged?.();
        },
        () => {
          setError("workout.cannotSave");
        },
      );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-3 p-4">
      <button type="button" className={secondaryButton} onClick={props.onBack}>
        {t("nav.back")}
      </button>
      <h2 className="text-3xl font-bold" ref={title} tabIndex={-1}>
        {t("program.heading")}
      </h2>
      {error !== undefined && <output className={errorText}>{t(error)}</output>}
      {editing === undefined ? (
        <>
          <button
            type="button"
            className={primaryButton}
            onClick={() => {
              setEditing("new");
            }}
          >
            {t("program.new")}
          </button>
          {programs !== undefined && (
            <ProgramList
              programs={programs}
              onStart={props.onStart}
              onEdit={setEditing}
              onDelete={(program) => {
                apply(store.deleteProgram(program.id, Date.now()));
              }}
            />
          )}
        </>
      ) : (
        <ProgramEditor
          program={editing === "new" ? undefined : editing}
          exercises={exercises}
          onSave={(program) => {
            apply(store.saveProgram(program));
          }}
          onCancel={() => {
            setEditing(undefined);
          }}
        />
      )}
      <p className="text-sm text-muted">{t("workout.privacy")}</p>
    </div>
  );
}
