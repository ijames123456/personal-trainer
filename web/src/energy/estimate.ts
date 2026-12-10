import * as c from "./constants";
import { bmi, katchMcArdle, lossRateTooHigh, mifflinStJeor, roundNonNegative } from "./formulas";
import type { BmrMethod, EnergyField, EnergyInput, EnergyResult, EnergyEstimate, Range, Sex, WarningCode } from "./types";

/** BMR together with the formula that produced it. */
interface Bmr {
  method: BmrMethod;
  kcal: number;
}

/** A calorie target and whether the safety floor changed it. */
interface Target {
  range: Range;
  floorApplied: boolean;
}

/** Unrounded numbers the warning rules look at. */
interface WarningFacts {
  bmi: number;
  tdeePoint: number;
  target: Target;
}

/**
 * @param value - the number to check.
 * @param min - lowest accepted value.
 * @param max - highest accepted value.
 * @returns true when value is finite and inside [min, max].
 */
function isInRange(value: number, min: number, max: number): boolean {
  return Number.isFinite(value) && value >= min && value <= max;
}

/**
 * @param birthYear - the year of birth.
 * @param currentYear - the year used to work out the age.
 * @returns true for a whole year (Go uses an int) giving an accepted age.
 */
function isBirthYear(birthYear: number, currentYear: number): boolean {
  return Number.isInteger(birthYear) && isInRange(currentYear - birthYear, c.MIN_AGE_YEARS, c.MAX_AGE_YEARS);
}

/**
 * Checks the numeric fields. The enum fields are already guaranteed by their types.
 * @param input - the data to check.
 * @param currentYear - passed in, like `now` in Go, so tests do not depend on the clock.
 * @returns every invalid field, in a fixed order; empty when all are valid.
 */
export function validateEnergyInput(input: EnergyInput, currentYear: number): EnergyField[] {
  const bodyFat = input.bodyFatPercent;
  const checks: [EnergyField, boolean][] = [
    ["weight_kg", isInRange(input.weightKg, c.MIN_WEIGHT_KG, c.MAX_WEIGHT_KG)],
    ["height_cm", isInRange(input.heightCm, c.MIN_HEIGHT_CM, c.MAX_HEIGHT_CM)],
    ["birth_year", isBirthYear(input.birthYear, currentYear)],
    [
      "body_fat_percent",
      bodyFat === undefined || isInRange(bodyFat, c.MIN_BODY_FAT_PERCENT, c.MAX_BODY_FAT_PERCENT),
    ],
  ];
  return checks.filter(([, valid]) => !valid).map(([field]) => field);
}

/**
 * @param input - valid input.
 * @param ageYears - age in years.
 * @returns BMR from measured body fat when there is one, otherwise from Mifflin-St Jeor.
 */
function basalRate(input: EnergyInput, ageYears: number): Bmr {
  if (input.bodyFatPercent === undefined) {
    const kcal = mifflinStJeor(input.weightKg, input.heightCm, ageYears, input.sex);
    return { method: "mifflin_st_jeor", kcal };
  }
  const leanMassKg = input.weightKg * (1 - input.bodyFatPercent / 100);
  return { method: "katch_mcardle", kcal: katchMcArdle(leanMassKg) };
}

/**
 * @param bmrKcal - the BMR point value.
 * @returns the BMR range, not rounded.
 */
function bmrRange(bmrKcal: number): Range {
  return { low: bmrKcal * c.BMR_LOW_FACTOR, point: bmrKcal, high: bmrKcal * c.BMR_HIGH_FACTOR };
}

/**
 * @param bmr - the BMR range.
 * @param multiplier - the activity multiplier.
 * @returns the TDEE range: both sources of error pushed the same way at each end.
 */
function tdeeRange(bmr: Range, multiplier: number): Range {
  return {
    low: bmr.low * (multiplier - c.MULTIPLIER_HALF_GAP),
    point: bmr.point * multiplier,
    high: bmr.high * (multiplier + c.MULTIPLIER_HALF_GAP),
  };
}

/**
 * @param tdee - the TDEE range.
 * @returns the target for gaining weight.
 */
function gainTarget(tdee: Range): Target {
  const range = {
    low: tdee.low + c.GAIN_LOW_KCAL,
    point: tdee.point + c.GAIN_POINT_KCAL,
    high: tdee.high + c.GAIN_HIGH_KCAL,
  };
  return { range, floorApplied: false };
}

/**
 * Keeps a target above the floor without ever pushing it above its own TDEE.
 * @param target - the target before the floor.
 * @param floor - the lowest wanted target.
 * @param tdee - the TDEE at the same end of the range.
 * @returns the clamped target.
 */
function clampToFloor(target: number, floor: number, tdee: number): number {
  return Math.min(tdee, Math.max(target, floor));
}

/**
 * @param sex - picks the general minimum.
 * @param tdee - the TDEE range.
 * @param bmrKcal - the BMR point value.
 * @returns the target for losing weight, with the safety floor applied.
 */
function loseTarget(sex: Sex, tdee: Range, bmrKcal: number): Target {
  const deficit = Math.min(c.MAX_DEFICIT_KCAL, Math.max(c.MIN_DEFICIT_KCAL, c.LOSS_FRACTION * tdee.point));
  const floor = Math.max(bmrKcal, c.SEX_FLOOR_KCAL[sex]);
  const range = {
    low: clampToFloor(tdee.low - deficit, floor, tdee.low),
    point: clampToFloor(tdee.point - deficit, floor, tdee.point),
    high: clampToFloor(tdee.high - deficit, floor, tdee.high),
  };
  return { range, floorApplied: range.point !== tdee.point - deficit };
}

/**
 * @param input - valid input.
 * @param tdee - the TDEE range.
 * @param bmrKcal - the BMR point value.
 * @param rawBmi - unrounded BMI.
 * @returns the calorie target for the goal.
 */
function calorieTarget(input: EnergyInput, tdee: Range, bmrKcal: number, rawBmi: number): Target {
  const maintain = { range: tdee, floorApplied: false };
  switch (input.goal) {
    case "maintain":
      return maintain;
    case "gain":
      return gainTarget(tdee);
    case "lose":
      // Underweight people get no deficit at all.
      return rawBmi < c.MIN_BMI_FOR_LOSS ? maintain : loseTarget(input.sex, tdee, bmrKcal);
  }
}

/**
 * @param input - valid input.
 * @returns grams of protein per day, not rounded.
 */
function proteinRange(input: EnergyInput): Range {
  const point = input.goal === "lose" ? c.PROTEIN_LOSS_G_PER_KG : c.PROTEIN_DEFAULT_G_PER_KG;
  return {
    low: c.PROTEIN_LOW_G_PER_KG * input.weightKg,
    point: point * input.weightKg,
    high: c.PROTEIN_HIGH_G_PER_KG * input.weightKg,
  };
}

/**
 * @param input - valid input.
 * @param facts - unrounded numbers from the calculation.
 * @returns the warning codes that apply, in a fixed order.
 */
function collectWarnings(input: EnergyInput, facts: WarningFacts): WarningCode[] {
  const { target } = facts;
  const losing = input.goal === "lose";
  const checks: [WarningCode, boolean][] = [
    ["bmi_below_18_5", losing && facts.bmi < c.MIN_BMI_FOR_LOSS],
    ["floor_applied", target.floorApplied],
    ["loss_rate_above_1pct_week", lossRateTooHigh(input.weightKg, facts.tdeePoint - target.range.point)],
    ["target_below_general_minimum", target.range.point < c.SEX_FLOOR_KCAL[input.sex]],
    ["protein_based_on_total_weight", input.bodyFatPercent === undefined && facts.bmi >= c.HIGH_BMI_FOR_PROTEIN],
  ];
  return checks.filter(([, applies]) => applies).map(([code]) => code);
}

/**
 * Rounding happens only here, at the very end.
 * @param range - unrounded values.
 * @returns the same range in whole numbers.
 */
function roundRange(range: Range): Range {
  return {
    low: roundNonNegative(range.low),
    point: roundNonNegative(range.point),
    high: roundNonNegative(range.high),
  };
}

/**
 * @param input - valid input.
 * @param ageYears - age in years.
 * @returns the full estimate.
 */
function buildEstimate(input: EnergyInput, ageYears: number): EnergyEstimate {
  const rawBmi = bmi(input.weightKg, input.heightCm);
  const basal = basalRate(input, ageYears);
  const bmr = bmrRange(basal.kcal);
  const tdee = tdeeRange(bmr, c.ACTIVITY_MULTIPLIERS[input.activity]);
  const target = calorieTarget(input, tdee, basal.kcal, rawBmi);
  return {
    bmrMethod: basal.method,
    bmi: roundNonNegative(rawBmi * 10) / 10,
    bmrKcal: roundRange(bmr),
    tdeeKcal: roundRange(tdee),
    targetKcal: roundRange(target.range),
    proteinG: roundRange(proteinRange(input)),
    warnings: collectWarnings(input, { bmi: rawBmi, tdeePoint: tdee.point, target }),
  };
}

/**
 * Calorie and protein estimates from body data. These are estimates, not medical advice.
 * @param input - the user's body data.
 * @param currentYear - the year used to work out the age.
 * @returns the estimate, or the list of invalid fields.
 */
export function estimateEnergy(input: EnergyInput, currentYear: number): EnergyResult {
  const fields = validateEnergyInput(input, currentYear);
  if (fields.length > 0) {
    return { ok: false, fields };
  }
  return { ok: true, estimate: buildEstimate(input, currentYear - input.birthYear) };
}
