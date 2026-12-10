// All stepper transitions. Pure: no clock, no storage, no DOM. React may call a
// reducer twice (StrictMode), and the same input must give the same output.
import { emptyValues, validatePage } from "./parse";
import type { Draft, DraftValues, Equipment, FieldErrors, Injury, Step, TextChange } from "./types";

/** Everything the stepper shows. */
export interface OnboardingState {
  step: Step;
  values: DraftValues;
  errors: FieldErrors;
  currentYear: number;
  /** True once the user did something worth saving. */
  dirty: boolean;
}

/** What can happen on the stepper. */
export type OnboardingAction =
  | { type: "edit"; change: TextChange }
  | { type: "toggleEquipment"; value: Equipment }
  | { type: "toggleInjury"; value: Injury }
  | { type: "next" }
  | { type: "back" }
  | { type: "skip" }
  | { type: "reject"; step: Step; errors: FieldErrors };

const NEXT_STEP: Readonly<Record<Step, Step>> = { 1: 2, 2: 3, 3: 3 };
const PREVIOUS_STEP: Readonly<Record<Step, Step>> = { 1: 1, 2: 1, 3: 2 };

/**
 * @param args - the saved draft, if any, and the year used to work out the age.
 * @returns the first state.
 */
export function initOnboarding(args: { draft: Draft | undefined; currentYear: number }): OnboardingState {
  const { draft, currentYear } = args;
  return { step: draft?.step ?? 1, values: draft?.values ?? emptyValues(), errors: {}, currentYear, dirty: false };
}

/**
 * A skipped page must not keep half-filled answers.
 * @param values - the form text.
 * @param step - the page being skipped; page 1 cannot be skipped.
 * @returns the values without that page's answers.
 */
export function clearPage(values: DraftValues, step: Step): DraftValues {
  const empty = emptyValues();
  if (step === 2) {
    const { trainingDays, sessionMinutes, experience, equipment } = empty;
    return { ...values, trainingDays, sessionMinutes, experience, equipment };
  }
  if (step === 3) return { ...values, bodyFatPercent: empty.bodyFatPercent, injuries: empty.injuries };
  return values;
}

/**
 * @param list - the chosen items.
 * @param value - the item that was tapped.
 * @returns a new list with the item added or removed.
 */
function toggled<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

/**
 * @param state - the current state.
 * @param change - new field values.
 * @returns the state with them, and without the old errors of those fields.
 */
function edit(state: OnboardingState, change: TextChange): OnboardingState {
  const kept = Object.entries(state.errors).filter(([field]) => !(field in change));
  return { ...state, values: { ...state.values, ...change }, errors: Object.fromEntries(kept), dirty: true };
}

/**
 * @param state - the current state.
 * @returns the next page, or the same page with its errors.
 */
function next(state: OnboardingState): OnboardingState {
  const errors = validatePage(state.step, state.values, state.currentYear);
  if (Object.keys(errors).length > 0) return { ...state, errors };
  return { ...state, step: NEXT_STEP[state.step], errors, dirty: true };
}

/**
 * @param state - the current state.
 * @param action - what happened.
 * @returns the new state; the old one is never changed.
 */
export function onboardingReducer(state: OnboardingState, action: OnboardingAction): OnboardingState {
  switch (action.type) {
    case "edit":
      return edit(state, action.change);
    case "toggleEquipment": {
      const equipment = toggled(state.values.equipment, action.value);
      return { ...state, values: { ...state.values, equipment }, dirty: true };
    }
    case "toggleInjury": {
      const injuries = toggled(state.values.injuries, action.value);
      return { ...state, values: { ...state.values, injuries }, dirty: true };
    }
    case "next":
      return next(state);
    case "back":
      return { ...state, step: PREVIOUS_STEP[state.step], errors: {}, dirty: true };
    case "skip": {
      const values = clearPage(state.values, state.step);
      return { ...state, values, step: NEXT_STEP[state.step], errors: {}, dirty: true };
    }
    case "reject":
      return { ...state, step: action.step, errors: action.errors };
  }
}
