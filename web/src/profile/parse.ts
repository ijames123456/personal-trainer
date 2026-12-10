// Turns form text into domain values ("parse, don't validate"), like Go's
// profile.New. Messages never contain the typed value: it is health data.
import * as c from "../energy/constants";
import { validateEnergyInput } from "../energy/estimate";
import type { EnergyField, EnergyInput } from "../energy/types";
import type { DraftValues, FieldErrors, FieldMessage, SavedProfile, Step, TrainingPrefs } from "./types";

/** What a number field holds. */
export type Parsed = { kind: "missing" } | { kind: "invalid" } | { kind: "ok"; value: number };

/** A saved profile, or the page that has to be fixed first. */
export type ProfileResult = { ok: true; profile: SavedProfile } | { ok: false; step: Step; errors: FieldErrors };

// Number("") is 0 and Number("1e2") is 100, so the text is checked first.
const DECIMAL = /^\d+(\.\d+)?$/;
const YEAR = /^\d{4}$/;
const REQUIRED: FieldMessage = { key: "field.required" };
// Thai users often type the Buddhist year; no accepted CE year is this large.
const BUDDHIST_YEARS = { min: 2400, max: 2700 };

/**
 * @param text - what the user typed.
 * @param pattern - the accepted shape.
 * @returns missing, invalid, or the number.
 */
function parseNumber(text: string, pattern: RegExp): Parsed {
  const trimmed = text.trim();
  if (trimmed === "") return { kind: "missing" };
  return pattern.test(trimmed) ? { kind: "ok", value: Number(trimmed) } : { kind: "invalid" };
}

/**
 * @param text - what the user typed.
 * @returns a plain non-negative decimal, or why it is not one.
 */
export function parseDecimal(text: string): Parsed {
  return parseNumber(text, DECIMAL);
}

/**
 * @param text - what the user typed.
 * @returns a four-digit year, or why it is not one.
 */
export function parseYear(text: string): Parsed {
  return parseNumber(text, YEAR);
}

/**
 * @param parsed - a parsed field.
 * @returns the number, or NaN (which every range check refuses).
 */
function numberOrNaN(parsed: Parsed): number {
  return parsed.kind === "ok" ? parsed.value : Number.NaN;
}

/**
 * @param parsed - a parsed field that failed its check.
 * @param range - the message for a number out of range.
 * @returns the message to show.
 */
function messageFor(parsed: Parsed, range: FieldMessage): FieldMessage {
  if (parsed.kind === "missing") return REQUIRED;
  return parsed.kind === "invalid" ? { key: "field.number" } : range;
}

/**
 * @param min - lowest accepted value.
 * @param max - highest accepted value.
 * @returns the out-of-range message.
 */
function between(min: number, max: number): FieldMessage {
  return { key: "field.between", params: { min, max } };
}

/**
 * Asks the energy module which numbers are out of range, so the bounds exist
 * only once in the web app.
 * @param values - the form text.
 * @param currentYear - the year used to work out the age.
 * @returns the invalid fields.
 */
function invalidNumbers(values: DraftValues, currentYear: number): ReadonlySet<EnergyField> {
  const bodyFat = parseDecimal(values.bodyFatPercent);
  const input: EnergyInput = {
    weightKg: numberOrNaN(parseDecimal(values.weightKg)),
    heightCm: numberOrNaN(parseDecimal(values.heightCm)),
    birthYear: numberOrNaN(parseYear(values.birthYear)),
    // The enums do not take part in the numeric checks.
    sex: "unspecified",
    activity: "sedentary",
    goal: "maintain",
    ...(bodyFat.kind === "missing" ? {} : { bodyFatPercent: numberOrNaN(bodyFat) }),
  };
  return new Set(validateEnergyInput(input, currentYear));
}

/**
 * @param text - the birth year as typed.
 * @param currentYear - the year used to work out the age.
 * @returns the message for a refused year.
 */
function birthYearMessage(text: string, currentYear: number): FieldMessage {
  const parsed = parseYear(text);
  if (parsed.kind === "ok" && parsed.value >= BUDDHIST_YEARS.min && parsed.value <= BUDDHIST_YEARS.max) {
    return { key: "field.buddhistYear" };
  }
  return messageFor(parsed, between(currentYear - c.MAX_AGE_YEARS, currentYear - c.MIN_AGE_YEARS));
}

/**
 * @param values - the form text.
 * @param currentYear - the year used to work out the age.
 * @returns the errors of page 1.
 */
function bodyErrors(values: DraftValues, currentYear: number): FieldErrors {
  const invalid = invalidNumbers(values, currentYear);
  const errors: FieldErrors = {};
  if (invalid.has("weight_kg")) {
    errors.weightKg = messageFor(parseDecimal(values.weightKg), between(c.MIN_WEIGHT_KG, c.MAX_WEIGHT_KG));
  }
  if (invalid.has("height_cm")) {
    errors.heightCm = messageFor(parseDecimal(values.heightCm), between(c.MIN_HEIGHT_CM, c.MAX_HEIGHT_CM));
  }
  if (invalid.has("birth_year")) {
    errors.birthYear = birthYearMessage(values.birthYear, currentYear);
  }
  if (values.sex === "") errors.sex = REQUIRED;
  if (values.activity === "") errors.activity = REQUIRED;
  if (values.goal === "") errors.goal = REQUIRED;
  return errors;
}

/**
 * @param values - the form text.
 * @param currentYear - the year used to work out the age.
 * @returns the errors of page 3.
 */
function extrasErrors(values: DraftValues, currentYear: number): FieldErrors {
  if (!invalidNumbers(values, currentYear).has("body_fat_percent")) return {};
  const range = between(c.MIN_BODY_FAT_PERCENT, c.MAX_BODY_FAT_PERCENT);
  return { bodyFatPercent: messageFor(parseDecimal(values.bodyFatPercent), range) };
}

/**
 * @param step - the page to check.
 * @param values - the form text.
 * @param currentYear - the year used to work out the age.
 * @returns the errors of that page; empty when it may be left.
 */
export function validatePage(step: Step, values: DraftValues, currentYear: number): FieldErrors {
  if (step === 1) return bodyErrors(values, currentYear);
  // Page 2 has only selects and checkboxes: nothing can be wrong.
  return step === 2 ? {} : extrasErrors(values, currentYear);
}

/**
 * @param values - the form text.
 * @returns the training answers, without the fields that were left empty.
 */
function toPrefs(values: DraftValues): TrainingPrefs {
  return {
    ...(values.trainingDays === "" ? {} : { trainingDays: Number(values.trainingDays) }),
    ...(values.sessionMinutes === "" ? {} : { sessionMinutes: Number(values.sessionMinutes) }),
    ...(values.experience === "" ? {} : { experience: values.experience }),
    equipment: values.equipment,
    injuries: values.injuries,
  };
}

/**
 * @param values - the form text.
 * @param currentYear - the year used to work out the age.
 * @param now - the time of saving, in milliseconds.
 * @returns the profile, or the first page with errors.
 */
export function toProfile(values: DraftValues, currentYear: number, now: number): ProfileResult {
  const first = bodyErrors(values, currentYear);
  const { sex, activity, goal } = values;
  // The enum checks repeat what bodyErrors found; they narrow the types.
  if (Object.keys(first).length > 0 || sex === "" || activity === "" || goal === "") {
    return { ok: false, step: 1, errors: first };
  }
  const third = extrasErrors(values, currentYear);
  if (Object.keys(third).length > 0) return { ok: false, step: 3, errors: third };

  const bodyFat = parseDecimal(values.bodyFatPercent);
  const body: EnergyInput = {
    weightKg: numberOrNaN(parseDecimal(values.weightKg)),
    heightCm: numberOrNaN(parseDecimal(values.heightCm)),
    birthYear: numberOrNaN(parseYear(values.birthYear)),
    sex,
    activity,
    goal,
    ...(bodyFat.kind === "ok" ? { bodyFatPercent: bodyFat.value } : {}),
  };
  return { ok: true, profile: { body, prefs: toPrefs(values), savedAt: now } };
}

/**
 * @returns a form with nothing filled in.
 */
export function emptyValues(): DraftValues {
  return {
    weightKg: "",
    heightCm: "",
    birthYear: "",
    sex: "",
    activity: "",
    goal: "",
    trainingDays: "",
    sessionMinutes: "",
    experience: "",
    equipment: [],
    bodyFatPercent: "",
    injuries: [],
  };
}

/**
 * @param value - an optional number.
 * @returns the form text for it.
 */
function toText(value: number | undefined): string {
  return value === undefined ? "" : String(value);
}

/**
 * Fills the form again, for editing.
 * @param profile - the saved profile.
 * @returns the form text.
 */
export function valuesFromProfile({ body, prefs }: SavedProfile): DraftValues {
  return {
    weightKg: toText(body.weightKg),
    heightCm: toText(body.heightCm),
    birthYear: toText(body.birthYear),
    sex: body.sex,
    activity: body.activity,
    goal: body.goal,
    trainingDays: toText(prefs.trainingDays),
    sessionMinutes: toText(prefs.sessionMinutes),
    experience: prefs.experience ?? "",
    equipment: prefs.equipment,
    bodyFatPercent: toText(body.bodyFatPercent),
    injuries: prefs.injuries,
  };
}
