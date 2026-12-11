// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildProgram, moveItem, newItem } from "./program";
import { createQueue } from "../storage/queue";
import type { Program, Workout } from "./types";
import { isReps, isTarget, isWeight, parseWeight, parseWhole, programNameError } from "./validate";
import { addEntry, addSet, finishWorkout, removeLastSet, startFromProgram, startWorkout } from "./workout";

const SQUAT = { exerciseId: "e_1", exerciseName: "Squat" };
const SET = { reps: 8, weightKg: 60, loggedAt: 5 };

/**
 * @returns a workout with one empty entry, and that entry's key.
 */
function oneEntry(): { workout: Workout; key: string } {
  const workout = addEntry(startWorkout(1000), SQUAT);
  return { workout, key: workout.entries[0]?.key ?? "" };
}

describe("validate", () => {
  it.each([
    [0, false],
    [1, true],
    [100, true],
    [101, false],
    [1.5, false],
    [Number.NaN, false],
  ])("reps %s -> %s", (reps, ok) => {
    expect(isReps(reps)).toBe(ok);
  });

  it.each([
    [-0.25, false],
    [0, true],
    [0.3, false],
    [62.25, true],
    [500, true],
    [500.25, false],
    [Number.NaN, false],
    [Number.POSITIVE_INFINITY, false],
  ])("weight %s -> %s", (kg, ok) => {
    expect(isWeight(kg)).toBe(ok);
  });

  it("checks a target", () => {
    expect(isTarget({ sets: 10, repsMin: 8, repsMax: 8 })).toBe(true);
    expect(isTarget({ sets: 11, repsMin: 8, repsMax: 8 })).toBe(false);
    expect(isTarget({ sets: 0, repsMin: 8, repsMax: 8 })).toBe(false);
    expect(isTarget({ sets: 3, repsMin: 9, repsMax: 8 })).toBe(false);
  });

  it("reads form text, with a decimal comma too", () => {
    expect(parseWeight(" 62,5 ")).toBe(62.5);
    expect(parseWeight("")).toBeNaN();
    expect(parseWhole("1e2")).toBeNaN();
    expect(parseWhole("")).toBeNaN();
  });

  it("checks a program name like an exercise name", () => {
    expect(programNameError("  ")).toBe("name.blank");
    expect(programNameError("a".repeat(101))).toBe("name.tooLong");
    expect(programNameError("a\u0001")).toBe("name.control");
    expect(programNameError("a".repeat(100))).toBeUndefined();
  });
});

describe("workout changes", () => {
  it("starts after the newest workout even when the clock went back", () => {
    expect(startWorkout(10, 50).startedAt).toBe(51);
  });

  it("leaves its input alone", () => {
    const { workout, key } = oneEntry();
    const before = structuredClone(workout);
    const withSet = addSet(workout, key, SET);
    removeLastSet(withSet, key);
    expect(workout).toEqual(before);
    expect(withSet.entries[0]?.sets).toEqual([SET]);
    expect(removeLastSet(withSet, key).entries[0]?.sets).toEqual([]);
  });

  it("refuses a bad set and stops at the limits", () => {
    let { workout } = oneEntry();
    const key = workout.entries[0]?.key ?? "";
    expect(addSet(workout, key, { ...SET, reps: 0 })).toBe(workout);
    for (let i = 0; i < 25; i++) workout = addSet(workout, key, SET);
    expect(workout.entries[0]?.sets).toHaveLength(20);
    for (let i = 0; i < 35; i++) workout = addEntry(workout, SQUAT);
    expect(workout.entries).toHaveLength(30);
  });

  it("finishes only with a set, and drops empty entries", () => {
    const { workout, key } = oneEntry();
    expect(finishWorkout(workout, 2000)).toBeUndefined();
    const done = finishWorkout(addEntry(addSet(workout, key, SET), SQUAT), 2000);
    expect(done?.finishedAt).toBe(2000);
    expect(done?.entries).toHaveLength(1);
  });

  it("copies names and targets from a program", () => {
    const target = { sets: 3, repsMin: 5, repsMax: 8 };
    const program: Program = { id: "p_1", name: "A", updatedAt: 1, items: [{ key: "k_1", ...SQUAT, target }] };
    const workout = startFromProgram(program, 1000);
    expect(workout).toMatchObject({ programId: "p_1", programName: "A", finishedAt: null });
    expect(workout.entries[0]).toMatchObject({ ...SQUAT, target, sets: [] });
    expect(workout.entries[0]?.target).not.toBe(target);
  });
});

describe("program changes", () => {
  it("builds a program only from good rows", () => {
    const row = newItem(SQUAT);
    expect(buildProgram(undefined, " A ", [row], 7)).toMatchObject({ name: "A", updatedAt: 7 });
    expect(buildProgram(undefined, "A", [], 7)).toBeUndefined();
    expect(buildProgram(undefined, "A", [{ ...row, repsMin: "13" }], 7)).toBeUndefined();
  });

  it("moves a row and ignores a move past the end", () => {
    expect(moveItem([1, 2, 3], 1, -1)).toEqual([2, 1, 3]);
    const list = [1, 2];
    expect(moveItem(list, 1, 1)).toBe(list);
  });
});

describe("queue", () => {
  it("starts a task only after the one before it, also after a failure", async () => {
    const run = createQueue();
    const order: string[] = [];
    let release = () => {};
    const first = run(
      () =>
        new Promise<void>((_resolve, reject) => {
          release = () => {
            order.push("first");
            reject(new Error("full"));
          };
        }),
    );
    const second = run(() => {
      order.push("second");
      return Promise.resolve();
    });
    await Promise.resolve();
    expect(order).toEqual([]);
    release();
    await expect(first).rejects.toThrow("full");
    await second;
    expect(order).toEqual(["first", "second"]);
  });
});

describe("buildProgram time", () => {
  it("is always later than the copy that was edited", () => {
    const row = { key: "k_1", exerciseId: "e_1", exerciseName: "Squat", sets: "3", repsMin: "5", repsMax: "8" };
    expect(buildProgram("p_1", "A", [row], 10, 50)?.updatedAt).toBe(51);
    expect(buildProgram("p_1", "A", [row], 60, 50)?.updatedAt).toBe(60);
  });
});
