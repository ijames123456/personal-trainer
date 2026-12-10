// @vitest-environment node
import { describe, expect, it } from "vitest";
import { planImport, sameMeasurement } from "./merge";
import type { Measurement } from "./types";

/**
 * @param measuredAt - any number; only equality matters here.
 * @param weightKg - an invented weight.
 * @returns a scan.
 */
function scan(measuredAt: number, weightKg = 70): Measurement {
  return { measuredAt, values: { weightKg }, extra: {} };
}

describe("planImport", () => {
  it("separates new, unchanged and changed scans", () => {
    const plan = planImport([scan(1), scan(2, 71), scan(3)], [scan(1), scan(2)]);
    expect(plan).toEqual({ toSave: [scan(2, 71), scan(3)], added: 1, unchanged: 1, changed: [2], conflicts: [] });
  });

  it("has nothing to save the second time", () => {
    const file = [scan(1), scan(2)];
    expect(planImport(file, planImport(file, []).toSave).toSave).toEqual([]);
  });

  it("collapses equal rows and reports contradicting ones", () => {
    expect(planImport([scan(1), scan(1)], []).toSave).toEqual([scan(1)]);
    expect(planImport([scan(1), scan(1, 71)], []).conflicts).toEqual([{ row: 3, firstRow: 2 }]);
  });
});

describe("sameMeasurement", () => {
  it("ignores key order", () => {
    const a = { ...scan(1), extra: { a: 1, b: 2 } };
    const b = { ...scan(1), extra: { b: 2, a: 1 } };
    expect(sameMeasurement(a, b)).toBe(true);
  });

  it("tells null from a missing column", () => {
    expect(sameMeasurement({ ...scan(1), extra: { a: null } }, scan(1))).toBe(false);
    expect(sameMeasurement({ ...scan(1), extra: { a: null } }, { ...scan(1), extra: { b: null } })).toBe(false);
  });
});
