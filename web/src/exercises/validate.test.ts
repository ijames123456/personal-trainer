import { describe, expect, it } from "vitest";
import { MAX_NAME_LENGTH, countRunes, goTrim, validateNewExercise } from "./validate";

describe("goTrim", () => {
  it("trims U+0085 like Go, which JS trim() does not", () => {
    expect(goTrim("\u0085Squat\u0085")).toBe("Squat");
    expect(validateNewExercise({ name: " Squat\u0085", group: "legs" })).toEqual({});
  });

  it("keeps U+FEFF like Go, which JS trim() strips", () => {
    expect(goTrim("\uFEFFSquat")).toBe("\uFEFFSquat");
    expect(goTrim("  Squat  ")).toBe("Squat");
  });
});

describe("countRunes", () => {
  it("counts code points, not UTF-16 units", () => {
    expect("💪".length).toBe(2);
    expect(countRunes("💪")).toBe(1);
  });

  it("counts a Thai vowel/tone mark as its own rune", () => {
    expect(countRunes("กี่")).toBe(3);
  });
});

describe("validateNewExercise", () => {
  it("accepts a valid exercise", () => {
    expect(validateNewExercise({ name: "Squat", group: "legs" })).toEqual({});
  });

  it("reports every bad field at once", () => {
    const errors = validateNewExercise({ name: "   ", group: "tail" });
    expect(errors.name).toBeDefined();
    expect(errors.group).toBeDefined();
  });

  it("allows exactly the maximum in runes, even with emoji", () => {
    expect(validateNewExercise({ name: "💪".repeat(MAX_NAME_LENGTH), group: "arms" })).toEqual({});
    expect(validateNewExercise({ name: "💪".repeat(MAX_NAME_LENGTH + 1), group: "arms" }).name).toBeDefined();
  });

  it("refuses control characters", () => {
    expect(validateNewExercise({ name: "Sq\nuat", group: "legs" }).name).toBeDefined();
  });

  it("refuses an empty group", () => {
    expect(validateNewExercise({ name: "Squat", group: "" }).group).toBeDefined();
  });
});
