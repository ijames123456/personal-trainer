// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { emptyValues, parseDecimal, toProfile, validatePage, valuesFromProfile } from "./parse";
import { CURRENT_YEAR, PROFILE, filledValues } from "./testData";
import type { DraftValues } from "./types";

interface ValidationCase {
  name: string;
  current_year: number;
  input: { weight_kg: number; height_cm: number; birth_year: number; body_fat_percent: number };
  want_fields: string[];
}

// Vitest runs from web/, so the shared file is one level up.
const vectors = JSON.parse(readFileSync(resolve("../testdata/energy/vectors.json"), "utf8")) as {
  validation: ValidationCase[];
};

const FIELD_NAMES: Readonly<Record<string, string>> = {
  weightKg: "weight_kg",
  heightCm: "height_cm",
  birthYear: "birth_year",
  bodyFatPercent: "body_fat_percent",
};

/**
 * @param values - the form text.
 * @param year - the current year.
 * @returns the invalid fields of pages 1 and 3, with the Go names.
 */
function invalidFields(values: DraftValues, year: number): string[] {
  const errors = { ...validatePage(1, values, year), ...validatePage(3, values, year) };
  return Object.keys(errors).map((field) => FIELD_NAMES[field] ?? field);
}

describe("parseDecimal", () => {
  it.each(["", "  "])("treats %j as missing", (text) => {
    expect(parseDecimal(text)).toEqual({ kind: "missing" });
  });

  it.each([
    ["70", 70],
    [" 70.5 ", 70.5],
  ])("reads %j", (text, value) => {
    expect(parseDecimal(text)).toEqual({ kind: "ok", value });
  });

  it.each(["70,5", "1e2", "Infinity", "-70", "70.", "0x46"])("refuses %j", (text) => {
    expect(parseDecimal(text)).toEqual({ kind: "invalid" });
  });
});

describe("validatePage", () => {
  it("asks for every required field", () => {
    const errors = validatePage(1, emptyValues(), CURRENT_YEAR);
    expect(Object.keys(errors)).toEqual(["weightKg", "heightCm", "birthYear", "sex", "activity", "goal"]);
    expect(new Set(Object.values(errors).map((error) => error.key))).toEqual(new Set(["field.required"]));
  });

  it("never puts the typed value in a message", () => {
    const values = { ...filledValues(), weightKg: "12345", heightCm: "tall", bodyFatPercent: "99" };
    const errors = { ...validatePage(1, values, CURRENT_YEAR), ...validatePage(3, values, CURRENT_YEAR) };
    expect(JSON.stringify(errors)).not.toMatch(/12345|tall|99/);
  });

  it("refuses a year that is not four digits", () => {
    const errors = validatePage(1, { ...filledValues(), birthYear: "1990.5" }, CURRENT_YEAR);
    expect(errors).toEqual({ birthYear: { key: "field.number" } });
  });

  it("explains a Buddhist-era year", () => {
    const errors = validatePage(1, { ...filledValues(), birthYear: "2539" }, CURRENT_YEAR);
    expect(errors).toEqual({ birthYear: { key: "field.buddhistYear" } });
  });

  it.each(vectors.validation)("agrees with Go: $name", ({ input, want_fields, current_year }) => {
    const values: DraftValues = {
      ...filledValues(),
      weightKg: String(input.weight_kg),
      heightCm: String(input.height_cm),
      birthYear: String(input.birth_year),
      bodyFatPercent: String(input.body_fat_percent),
    };
    expect(invalidFields(values, current_year)).toEqual(want_fields);
  });
});

describe("toProfile", () => {
  it("builds a profile and leaves empty answers out", () => {
    const result = toProfile(filledValues(), CURRENT_YEAR, 1000);
    expect(result).toEqual({ ok: true, profile: PROFILE });
  });

  it("points at page 3 for a bad body fat", () => {
    const result = toProfile({ ...filledValues(), bodyFatPercent: "99" }, CURRENT_YEAR, 1000);
    expect(result).toMatchObject({ ok: false, step: 3 });
  });

  it("round-trips through the form", () => {
    const prefs = { trainingDays: 3, sessionMinutes: 45, experience: "some" as const, equipment: [], injuries: [] };
    const profile = { ...PROFILE, prefs };
    expect(toProfile(valuesFromProfile(profile), CURRENT_YEAR, 1000)).toEqual({ ok: true, profile });
  });
});
