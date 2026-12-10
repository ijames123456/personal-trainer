// Synthetic data for tests: case 1 of testdata/energy/vectors.json. Never use
// values from a real InBody export.
import { vi } from "vitest";
import { emptyValues } from "./parse";
import type { ProfileStore, Stored } from "./store";
import type { DraftValues, SavedProfile } from "./types";

export const CURRENT_YEAR = 2026;

/**
 * @returns page 1 filled in; the rest empty.
 */
export function filledValues(): DraftValues {
  return {
    ...emptyValues(),
    weightKg: "70",
    heightCm: "170",
    birthYear: "1996",
    sex: "male",
    activity: "moderate",
    goal: "maintain",
  };
}

export const PROFILE: SavedProfile = {
  body: { weightKg: 70, heightCm: 170, birthYear: 1996, sex: "male", activity: "moderate", goal: "maintain" },
  prefs: { equipment: [], injuries: [] },
  savedAt: 1000,
};

/**
 * @param stored - what the fake device holds at the start.
 * @returns a store whose calls a test can inspect; writes do nothing.
 */
export function fakeStore(stored: Partial<Stored> = {}) {
  const done = () => Promise.resolve();
  return {
    read: vi.fn<ProfileStore["read"]>(() => Promise.resolve({ draft: undefined, profile: undefined, ...stored })),
    saveDraft: vi.fn<ProfileStore["saveDraft"]>(done),
    saveProfile: vi.fn<ProfileStore["saveProfile"]>(done),
    discardDraft: vi.fn<ProfileStore["discardDraft"]>(done),
    adoptProfile: vi.fn<ProfileStore["adoptProfile"]>(() => Promise.resolve(true)),
    deleteAll: vi.fn<ProfileStore["deleteAll"]>(done),
  };
}
