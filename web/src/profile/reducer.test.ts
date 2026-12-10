// @vitest-environment node
import { describe, expect, it } from "vitest";
import { initOnboarding, onboardingReducer, type OnboardingState } from "./reducer";
import { CURRENT_YEAR, filledValues } from "./testData";
import type { Step } from "./types";

/**
 * @param step - the page to be on.
 * @returns a state with page 1 filled in.
 */
function at(step: Step): OnboardingState {
  return initOnboarding({ draft: { step, values: filledValues() }, currentYear: CURRENT_YEAR });
}

describe("onboardingReducer", () => {
  it("stays on page 1 and lists every bad field", () => {
    const empty = initOnboarding({ draft: undefined, currentYear: CURRENT_YEAR });
    const state = onboardingReducer(empty, { type: "next" });
    expect(state.step).toBe(1);
    expect(Object.keys(state.errors)).toHaveLength(6);
  });

  it("goes forward and back", () => {
    const second = onboardingReducer(at(1), { type: "next" });
    expect(second.step).toBe(2);
    expect(onboardingReducer(second, { type: "back" }).step).toBe(1);
  });

  it("starts clean from a draft", () => {
    expect(at(2)).toMatchObject({ step: 2, dirty: false, values: filledValues() });
  });

  it("clears only the edited field's error", () => {
    const empty = initOnboarding({ draft: undefined, currentYear: CURRENT_YEAR });
    const refused = onboardingReducer(empty, { type: "next" });
    const state = onboardingReducer(refused, { type: "edit", change: { weightKg: "70" } });
    expect(state.errors.weightKg).toBeUndefined();
    expect(state.errors.heightCm).toEqual({ key: "field.required" });
  });

  it("toggles equipment on and off", () => {
    const on = onboardingReducer(at(2), { type: "toggleEquipment", value: "barbell" });
    expect(on.values.equipment).toEqual(["barbell"]);
    expect(onboardingReducer(on, { type: "toggleEquipment", value: "barbell" }).values.equipment).toEqual([]);
  });

  it("forgets a skipped page", () => {
    const filled = onboardingReducer(at(2), { type: "edit", change: { sessionMinutes: "45" } });
    const skipped = onboardingReducer(filled, { type: "skip" });
    expect(skipped).toMatchObject({ step: 3, values: { sessionMinutes: "", weightKg: "70" } });
  });
});
