/**
 * The accepted values mirror Go's `internal/profile` enums, so one shared test
 * vector file can drive both languages.
 */
export const SEXES = ["male", "female", "unspecified"] as const;
/** Sex as used by the energy formula only. */
export type Sex = (typeof SEXES)[number];

/** Activity levels, from little movement to very heavy. */
export const ACTIVITY_LEVELS = ["sedentary", "light", "moderate", "active", "very_active"] as const;
/** One activity level. */
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number];

/** Body-weight goals. */
export const GOALS = ["lose", "maintain", "gain"] as const;
/** One body-weight goal. */
export type Goal = (typeof GOALS)[number];

const KNOWN_SEXES: ReadonlySet<string> = new Set<string>(SEXES);
const KNOWN_ACTIVITY_LEVELS: ReadonlySet<string> = new Set<string>(ACTIVITY_LEVELS);
const KNOWN_GOALS: ReadonlySet<string> = new Set<string>(GOALS);

/**
 * Type guard for Sex.
 * @param value - any string.
 * @returns true when value is one of SEXES.
 */
export function isSex(value: string): value is Sex {
  return KNOWN_SEXES.has(value);
}

/**
 * Type guard for ActivityLevel.
 * @param value - any string.
 * @returns true when value is one of ACTIVITY_LEVELS.
 */
export function isActivityLevel(value: string): value is ActivityLevel {
  return KNOWN_ACTIVITY_LEVELS.has(value);
}

/**
 * Type guard for Goal.
 * @param value - any string.
 * @returns true when value is one of GOALS.
 */
export function isGoal(value: string): value is Goal {
  return KNOWN_GOALS.has(value);
}

/** What the formulas need. Metric units only. This is health data: never log it. */
export interface EnergyInput {
  weightKg: number;
  heightCm: number;
  birthYear: number;
  sex: Sex;
  activity: ActivityLevel;
  goal: Goal;
  /** A measured body-fat percentage; when present, Katch-McArdle is used. */
  bodyFatPercent?: number;
}

/** An estimate shown as a range, because the formulas are not exact. */
export interface Range {
  low: number;
  point: number;
  high: number;
}

/** Which BMR formula produced the number. */
export type BmrMethod = "mifflin_st_jeor" | "katch_mcardle";

/** Codes, not sentences: the UI decides the wording and the language. */
export type WarningCode =
  | "bmi_below_18_5"
  | "floor_applied"
  | "loss_rate_above_1pct_week"
  | "target_below_general_minimum"
  | "protein_based_on_total_weight";

/** The result of the formulas. kcal per day and grams per day are whole numbers. */
export interface EnergyEstimate {
  bmrMethod: BmrMethod;
  /** One decimal place, for display. Rules compare the unrounded value. */
  bmi: number;
  bmrKcal: Range;
  tdeeKcal: Range;
  targetKcal: Range;
  proteinG: Range;
  warnings: readonly WarningCode[];
}

/** The numeric fields that can be invalid; names match the Go API. */
export type EnergyField = "weight_kg" | "height_cm" | "birth_year" | "body_fat_percent";

/** A discriminated union, like ApiResult in lesson 5. */
export type EnergyResult = { ok: true; estimate: EnergyEstimate } | { ok: false; fields: EnergyField[] };
