// Everything in this folder handles health data: never log it, never send it.
import type { ActivityLevel, EnergyInput, Goal, Sex } from "../energy/types";
import type { MessageKey } from "../i18n/messages";

/** Training experience. */
export const EXPERIENCES = ["new", "some", "experienced"] as const;
/** One experience level. */
export type Experience = (typeof EXPERIENCES)[number];

/** Equipment the user can train with. */
export const EQUIPMENT = ["bodyweight", "dumbbells", "barbell", "machines", "bands"] as const;
/** One piece of equipment. */
export type Equipment = (typeof EQUIPMENT)[number];

/** Injury areas. Tags only: free text would invite diagnoses. */
export const INJURIES = ["knee", "lower_back", "shoulder", "wrist", "other"] as const;
/** One injury tag. */
export type Injury = (typeof INJURIES)[number];

/** Training days per week, as the select values. */
export const TRAINING_DAYS = ["1", "2", "3", "4", "5", "6", "7"] as const;
/** Minutes per session, as the select values. */
export const SESSION_MINUTES = ["30", "45", "60", "90"] as const;

/** Page of the stepper. */
export type Step = 1 | 2 | 3;

/**
 * What the form holds: raw text, so a half-typed "70." survives a reload.
 * "" means not chosen.
 */
export interface DraftValues {
  weightKg: string;
  heightCm: string;
  birthYear: string;
  sex: Sex | "";
  activity: ActivityLevel | "";
  goal: Goal | "";
  trainingDays: string;
  sessionMinutes: string;
  experience: Experience | "";
  equipment: Equipment[];
  bodyFatPercent: string;
  injuries: Injury[];
}

/** An unfinished onboarding. */
export interface Draft {
  step: Step;
  values: DraftValues;
}

/** The optional training answers. */
export interface TrainingPrefs {
  trainingDays?: number;
  sessionMinutes?: number;
  experience?: Experience;
  equipment: Equipment[];
  injuries: Injury[];
}

/** A finished profile. The estimate is not here: it is computed when shown. */
export interface SavedProfile {
  body: EnergyInput;
  prefs: TrainingPrefs;
  /** Milliseconds since 1970. */
  savedAt: number;
}

/** Fields typed or picked one value at a time. */
export type TextField = Exclude<keyof DraftValues, "equipment" | "injuries">;
/** A change to one or more of those fields. */
export type TextChange = Partial<Pick<DraftValues, TextField>>;
/** A message key and its values: translated when shown, so a language switch updates it. */
export interface FieldMessage {
  key: MessageKey;
  params?: Readonly<Record<string, number>>;
}
/** One message per invalid field. */
export type FieldErrors = Partial<Record<keyof DraftValues, FieldMessage>>;

const KNOWN_EXPERIENCES: ReadonlySet<string> = new Set<string>(EXPERIENCES);
const KNOWN_EQUIPMENT: ReadonlySet<string> = new Set<string>(EQUIPMENT);
const KNOWN_INJURIES: ReadonlySet<string> = new Set<string>(INJURIES);
const KNOWN_TRAINING_DAYS: ReadonlySet<string> = new Set<string>(TRAINING_DAYS);
const KNOWN_SESSION_MINUTES: ReadonlySet<string> = new Set<string>(SESSION_MINUTES);

/**
 * Type guard for Experience.
 * @param value - any string.
 * @returns true when value is one of EXPERIENCES.
 */
export function isExperience(value: string): value is Experience {
  return KNOWN_EXPERIENCES.has(value);
}

/**
 * Type guard for Equipment.
 * @param value - any string.
 * @returns true when value is one of EQUIPMENT.
 */
export function isEquipment(value: string): value is Equipment {
  return KNOWN_EQUIPMENT.has(value);
}

/**
 * Type guard for Injury.
 * @param value - any string.
 * @returns true when value is one of INJURIES.
 */
export function isInjury(value: string): value is Injury {
  return KNOWN_INJURIES.has(value);
}

/**
 * @param value - any string.
 * @returns true when value is one of TRAINING_DAYS.
 */
export function isTrainingDays(value: string): boolean {
  return KNOWN_TRAINING_DAYS.has(value);
}

/**
 * @param value - any string.
 * @returns true when value is one of SESSION_MINUTES.
 */
export function isSessionMinutes(value: string): boolean {
  return KNOWN_SESSION_MINUTES.has(value);
}
