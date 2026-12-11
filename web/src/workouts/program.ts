// Pure changes of a program being edited.
import { goTrim } from "../exercises/validate";
import { newId } from "./ids";
import type { ExerciseRef, PlannedExercise, Program } from "./types";
import { isTarget, MAX_ITEMS, parseWhole, programNameError } from "./validate";

/** One editor row: the numbers stay text until Save. */
export interface ItemDraft extends ExerciseRef {
  key: string;
  sets: string;
  repsMin: string;
  repsMax: string;
}

/**
 * @param exercise - what was picked.
 * @returns a new row with a usual target (3 sets of 8–12) filled in.
 */
export function newItem({ exerciseId, exerciseName }: ExerciseRef): ItemDraft {
  return { key: newId("k"), exerciseId, exerciseName, sets: "3", repsMin: "8", repsMax: "12" };
}

/**
 * @param item - a saved item.
 * @returns the editor row for it.
 */
export function toDraft({ key, exerciseId, exerciseName, target }: PlannedExercise): ItemDraft {
  return {
    key,
    exerciseId,
    exerciseName,
    sets: String(target.sets),
    repsMin: String(target.repsMin),
    repsMax: String(target.repsMax),
  };
}

/**
 * @param draft - one row.
 * @returns the planned exercise, or undefined when a number is refused.
 */
export function fromDraft(draft: ItemDraft): PlannedExercise | undefined {
  const target = {
    sets: parseWhole(draft.sets),
    repsMin: parseWhole(draft.repsMin),
    repsMax: parseWhole(draft.repsMax),
  };
  const { key, exerciseId, exerciseName } = draft;
  return isTarget(target) ? { key, exerciseId, exerciseName, target } : undefined;
}

/**
 * @param id - the program's ID, or undefined for a new one.
 * @param name - the name as typed.
 * @param drafts - the rows.
 * @param now - the time of saving.
 * @param previous - the update time of the copy being edited, if any.
 * @returns the program, or undefined when something is refused.
 */
export function buildProgram(
  id: string | undefined,
  name: string,
  drafts: readonly ItemDraft[],
  now: number,
  previous = 0,
): Program | undefined {
  const items = drafts.map(fromDraft).filter((item) => item !== undefined);
  if (programNameError(name) !== undefined) return undefined;
  if (items.length !== drafts.length || items.length === 0 || items.length > MAX_ITEMS) return undefined;
  // An edit must beat the copy it was made from, even when this clock is behind
  // the one of the device that saved it.
  return { id: id ?? newId("p"), name: goTrim(name), items, updatedAt: Math.max(now, previous + 1) };
}

/**
 * @param items - the rows.
 * @param index - the row to move.
 * @param step - -1 for up, 1 for down.
 * @returns a new list; the same one when the row cannot move.
 */
export function moveItem<T>(items: readonly T[], index: number, step: -1 | 1): readonly T[] {
  const a = items[index];
  const b = items[index + step];
  if (a === undefined || b === undefined) return items;
  return items.with(index, b).with(index + step, a);
}
