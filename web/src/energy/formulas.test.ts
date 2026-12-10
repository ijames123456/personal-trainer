import { estimateEnergy, validateEnergyInput } from "./estimate";
import { roundNonNegative } from "./formulas";
import type { EnergyInput } from "./types";

// What JSON cannot express (NaN, Infinity) is tested here, not in the shared file.
const VALID: EnergyInput = {
  weightKg: 70,
  heightCm: 170,
  birthYear: 1996,
  sex: "male",
  activity: "light",
  goal: "maintain",
};

describe("validateEnergyInput", () => {
  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])("refuses %s", (bad) => {
    const input = { ...VALID, weightKg: bad, heightCm: bad, birthYear: bad, bodyFatPercent: bad };
    expect(validateEnergyInput(input, 2026)).toEqual(["weight_kg", "height_cm", "birth_year", "body_fat_percent"]);
  });

  it("refuses a fractional birth year", () => {
    expect(validateEnergyInput({ ...VALID, birthYear: 1990.5 }, 2026)).toEqual(["birth_year"]);
  });

  it("returns the bad fields instead of an estimate", () => {
    expect(estimateEnergy({ ...VALID, weightKg: 0 }, 2026)).toEqual({ ok: false, fields: ["weight_kg"] });
  });
});

describe("roundNonNegative", () => {
  it("rounds halves up, unlike Python round or C# Math.Round", () => {
    expect([roundNonNegative(2.5), roundNonNegative(1617.5)]).toEqual([3, 1618]);
  });
});
