import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { estimateEnergy, validateEnergyInput } from "./estimate";
import { leanMassMismatch, lossRateTooHigh } from "./formulas";
import { isActivityLevel, isGoal, isSex } from "./types";
import type { EnergyEstimate, EnergyInput, Range } from "./types";

/** A JSON object whose values are not checked yet. */
type Json = Record<string, unknown>;

/**
 * @param value - anything from JSON.parse.
 * @returns true when value is a plain object.
 */
function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * @param value - anything.
 * @returns value as an object; throws when it is not one.
 */
function asObject(value: unknown): Json {
  if (isObject(value)) {
    return value;
  }
  throw new Error("vector file: expected an object");
}

/**
 * @param object - a JSON object.
 * @param key - the property to read.
 * @returns the number at key; throws when it is not a number.
 */
function num(object: Json, key: string): number {
  const value = object[key];
  if (typeof value === "number") {
    return value;
  }
  throw new Error(`vector file: ${key} is not a number`);
}

/**
 * @param object - a JSON object.
 * @param key - the property to read.
 * @returns the string at key; throws when it is not a string.
 */
function text(object: Json, key: string): string {
  const value = object[key];
  if (typeof value === "string") {
    return value;
  }
  throw new Error(`vector file: ${key} is not a string`);
}

/**
 * @param object - a JSON object.
 * @param key - the property to read.
 * @returns the array at key; throws when it is not an array.
 */
function list(object: Json, key: string): unknown[] {
  const value = object[key];
  if (Array.isArray(value)) {
    return value;
  }
  throw new Error(`vector file: ${key} is not an array`);
}

/**
 * @param object - the "input" object of a case.
 * @returns the typed input; throws on an unknown enum value.
 */
function readInput(object: Json): EnergyInput {
  const sex = text(object, "sex");
  const activity = text(object, "activity_level");
  const goal = text(object, "goal");
  if (!isSex(sex) || !isActivityLevel(activity) || !isGoal(goal)) {
    throw new Error("vector file: unknown enum value");
  }
  const input: EnergyInput = {
    weightKg: num(object, "weight_kg"),
    heightCm: num(object, "height_cm"),
    birthYear: num(object, "birth_year"),
    sex,
    activity,
    goal,
  };
  // JSON null means "not measured"; the TS type wants the property to be absent.
  if (object["body_fat_percent"] === null) {
    return input;
  }
  return { ...input, bodyFatPercent: num(object, "body_fat_percent") };
}

/**
 * @param object - a low/point/high object.
 * @returns the range.
 */
function readRange(object: Json): Range {
  return { low: num(object, "low"), point: num(object, "point"), high: num(object, "high") };
}

/**
 * @param estimate - what the code produced.
 * @returns the same data in the snake_case shape of the vector file.
 */
function toWire(estimate: EnergyEstimate): Json {
  return {
    bmr_method: estimate.bmrMethod,
    bmi: estimate.bmi,
    bmr_kcal: estimate.bmrKcal,
    tdee_kcal: estimate.tdeeKcal,
    target_kcal: estimate.targetKcal,
    protein_g: estimate.proteinG,
    warnings: estimate.warnings,
  };
}

/**
 * @param want - the "want" object of a case.
 * @returns the expected values, with every field checked.
 */
function readWant(want: Json): Json {
  return {
    bmr_method: text(want, "bmr_method"),
    bmi: num(want, "bmi"),
    bmr_kcal: readRange(asObject(want["bmr_kcal"])),
    tdee_kcal: readRange(asObject(want["tdee_kcal"])),
    target_kcal: readRange(asObject(want["target_kcal"])),
    protein_g: readRange(asObject(want["protein_g"])),
    warnings: list(want, "warnings"),
  };
}

// npm runs from web/ (see CLAUDE.md), so the shared file is one level up.
const FILE = resolve(process.cwd(), "../testdata/energy/vectors.json");
const vectors = asObject(JSON.parse(readFileSync(FILE, "utf8")));

/**
 * @param section - a top-level array of the vector file.
 * @returns its cases.
 */
function cases(section: string): Json[] {
  return list(vectors, section).map(asObject);
}

describe("shared energy vectors", () => {
  it("has cases in every section", () => {
    expect(num(vectors, "version")).toBe(1);
    expect(cases("estimates").length).toBeGreaterThanOrEqual(11);
    expect(cases("validation").length).toBeGreaterThanOrEqual(5);
    expect(cases("loss_rate").length).toBeGreaterThanOrEqual(4);
    expect(cases("lean_mass_check").length).toBeGreaterThanOrEqual(4);
  });

  it.each(cases("estimates"))("estimate: $name", (testCase) => {
    const result = estimateEnergy(readInput(asObject(testCase["input"])), num(testCase, "current_year"));
    expect(result.ok && toWire(result.estimate)).toEqual(readWant(asObject(testCase["want"])));
  });

  it.each(cases("validation"))("validation: $name", (testCase) => {
    const input = readInput(asObject(testCase["input"]));
    expect(validateEnergyInput(input, num(testCase, "current_year"))).toEqual(list(testCase, "want_fields"));
  });

  it.each(cases("loss_rate"))("loss rate: $weight_kg kg, $deficit_kcal_per_day kcal", (testCase) => {
    const got = lossRateTooHigh(num(testCase, "weight_kg"), num(testCase, "deficit_kcal_per_day"));
    expect(got).toBe(testCase["want"]);
  });

  it.each(cases("lean_mass_check"))("lean mass: $weight_kg kg", (testCase) => {
    const got = leanMassMismatch(num(testCase, "weight_kg"), num(testCase, "fat_mass_kg"), num(testCase, "bmr_kcal"));
    expect(got).toBe(testCase["want"]);
  });
});
