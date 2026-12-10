import {
  KATCH_BASE_KCAL,
  KATCH_KCAL_PER_LEAN_KG,
  KCAL_PER_KG,
  LEAN_MASS_TOLERANCE_KG,
  MAX_WEEKLY_LOSS_FRACTION,
  MIFFLIN_SEX_OFFSET,
} from "./constants";
import type { Sex } from "./types";

/**
 * Basal metabolic rate by Mifflin-St Jeor.
 * @param weightKg - body weight in kilograms.
 * @param heightCm - height in centimetres.
 * @param ageYears - age in years.
 * @param sex - picks the constant offset.
 * @returns kcal per day, not rounded.
 */
export function mifflinStJeor(weightKg: number, heightCm: number, ageYears: number, sex: Sex): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * ageYears + MIFFLIN_SEX_OFFSET[sex];
}

/**
 * Basal metabolic rate by Katch-McArdle.
 * @param leanMassKg - body weight without fat, in kilograms.
 * @returns kcal per day, not rounded.
 */
export function katchMcArdle(leanMassKg: number): number {
  return KATCH_BASE_KCAL + KATCH_KCAL_PER_LEAN_KG * leanMassKg;
}

/**
 * Body mass index.
 * @param weightKg - body weight in kilograms.
 * @param heightCm - height in centimetres.
 * @returns kg per square metre, not rounded.
 */
export function bmi(weightKg: number, heightCm: number): number {
  // Go uses the same order of operations, so both get the same double.
  const metres = heightCm / 100;
  return weightKg / (metres * metres);
}

/**
 * Says whether a daily deficit means losing more than 1% of body weight a week.
 * Today this never happens: the BMI 18.5 rule and the input bounds together keep
 * every deficit under the limit. It matters once users can type their own target,
 * or if a bound or a deficit constant changes.
 * @param weightKg - body weight in kilograms.
 * @param deficitKcalPerDay - how far below TDEE the target is.
 * @returns true when the weekly loss is above the limit (equal is allowed).
 */
export function lossRateTooHigh(weightKg: number, deficitKcalPerDay: number): boolean {
  return (deficitKcalPerDay * 7) / KCAL_PER_KG > MAX_WEEKLY_LOSS_FRACTION * weightKg;
}

/**
 * Lean mass implied by a measured BMR: Katch-McArdle solved for lean mass.
 * @param bmrKcal - BMR in kcal per day.
 * @returns kilograms.
 */
export function leanMassFromBmr(bmrKcal: number): number {
  return (bmrKcal - KATCH_BASE_KCAL) / KATCH_KCAL_PER_LEAN_KG;
}

/**
 * Cross-checks two ways of getting lean mass, to spot a bad scan or a misread column.
 * @param weightKg - body weight in kilograms.
 * @param fatMassKg - fat mass in kilograms.
 * @param bmrKcal - BMR in kcal per day from the same measurement.
 * @returns true when the two lean masses differ by more than the tolerance.
 */
export function leanMassMismatch(weightKg: number, fatMassKg: number, bmrKcal: number): boolean {
  return Math.abs(weightKg - fatMassKg - leanMassFromBmr(bmrKcal)) > LEAN_MASS_TOLERANCE_KG;
}

/**
 * Rounds half up. Only for values >= 0: there JS Math.round and Go math.Round
 * agree, while for negative halves they do not.
 * @param x - a value that is zero or positive.
 * @returns the nearest whole number.
 */
export function roundNonNegative(x: number): number {
  return Math.round(x);
}
