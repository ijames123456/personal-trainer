import { countRunes, goTrim, MAX_NAME_LENGTH } from "../exercises/validate";
import type { MessageKey } from "../i18n/messages";
import { parseDecimal } from "../profile/parse";
import type { Target } from "./types";

// All bounds are inclusive.
export const MIN_REPS = 1;
export const MAX_REPS = 100;
export const MAX_WEIGHT_KG = 500;
/** Smallest plate step; 0.25 is exact in binary, so `%` has no rounding noise. */
export const WEIGHT_STEP_KG = 0.25;
export const MAX_TARGET_SETS = 10;
export const MAX_ENTRIES = 30;
export const MAX_SETS = 20;
export const MAX_ITEMS = 30;

const INTEGER = /^\d+$/;
const CONTROL_CHARS = /\p{Cc}/u;

/**
 * @param value - any number.
 * @param min - lowest accepted.
 * @param max - highest accepted.
 * @returns true for a whole number in the range.
 */
function isWhole(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

/**
 * @param reps - repetitions.
 * @returns true when a set may have that many.
 */
export function isReps(reps: number): boolean {
  return isWhole(reps, MIN_REPS, MAX_REPS);
}

/**
 * @param kg - weight in kg.
 * @returns true for 0–500 in steps of 0.25.
 */
export function isWeight(kg: number): boolean {
  return Number.isFinite(kg) && kg >= 0 && kg <= MAX_WEIGHT_KG && kg % WEIGHT_STEP_KG === 0;
}

/**
 * @param target - planned sets and rep range.
 * @returns true when every number is in range and min <= max.
 */
export function isTarget({ sets, repsMin, repsMax }: Target): boolean {
  return isWhole(sets, 1, MAX_TARGET_SETS) && isReps(repsMin) && isReps(repsMax) && repsMin <= repsMax;
}

/**
 * @param text - what the user typed.
 * @returns the whole number, or NaN, which every range check refuses.
 */
export function parseWhole(text: string): number {
  const trimmed = text.trim();
  return INTEGER.test(trimmed) ? Number(trimmed) : Number.NaN;
}

/**
 * A phone keyboard may offer a decimal comma, so "62,5" is read as 62.5.
 * @param text - what the user typed.
 * @returns the weight, or NaN.
 */
export function parseWeight(text: string): number {
  const parsed = parseDecimal(text.replace(",", "."));
  return parsed.kind === "ok" ? parsed.value : Number.NaN;
}

/**
 * Same rules as an exercise name.
 * @param raw - the name as typed.
 * @returns the message key, or undefined when the name is fine.
 */
export function programNameError(raw: string): MessageKey | undefined {
  const name = goTrim(raw);
  if (name === "") return "name.blank";
  if (countRunes(name) > MAX_NAME_LENGTH) return "name.tooLong";
  return CONTROL_CHARS.test(name) ? "name.control" : undefined;
}
