import { describe, expect, it, vi } from "vitest";
import { loadExercise, loadList, type Deps } from "./offline";
import type { Exercise } from "./types";

const SQUAT: Exercise = { id: "e_1", name: "Squat", group: "legs" };
const NETWORK = { ok: false, error: { code: "network", message: "could not reach the server" } } as const;
const BROKEN = { ok: false, error: { code: "internal", message: "internal error" } } as const;

/**
 * Builds fake dependencies: the API answers `network` and a copy exists,
 * unless a test overrides a part.
 * @param overrides - parts to replace.
 * @returns the fakes.
 */
function fakeDeps(overrides: Partial<Deps> = {}): Deps {
  return {
    fetchList: () => Promise.resolve(NETWORK),
    fetchOne: () => Promise.resolve(NETWORK),
    store: {
      save: vi.fn(() => Promise.resolve()),
      read: vi.fn(() => Promise.resolve({ items: [SQUAT], savedAt: 1000 })),
      find: vi.fn(() => Promise.resolve(SQUAT)),
    },
    now: () => 5000,
    ...overrides,
  };
}

/**
 * A store where every call fails, as in a private window.
 * @returns the store.
 */
function failingStore(): Deps["store"] {
  const fail = () => Promise.reject(new Error("no storage"));
  return { save: fail, read: fail, find: fail };
}

describe("loadList", () => {
  it("saves what the API answered", async () => {
    const deps = fakeDeps({ fetchList: () => Promise.resolve({ ok: true, data: [SQUAT] }) });
    expect(await loadList("legs", undefined, deps)).toEqual({ ok: true, data: [SQUAT] });
    expect(deps.store.save).toHaveBeenCalledWith("legs", { items: [SQUAT], savedAt: 5000 });
  });

  it("uses the copy when the server cannot be reached", async () => {
    expect(await loadList("legs", undefined, fakeDeps())).toEqual({ ok: true, data: [SQUAT], savedAt: 1000 });
  });

  it("shows the network error when there is no copy", async () => {
    const deps = fakeDeps();
    deps.store.read = () => Promise.resolve(undefined);
    expect(await loadList("legs", undefined, deps)).toEqual(NETWORK);
  });

  it("never hides a server error behind the copy", async () => {
    const deps = fakeDeps({ fetchList: () => Promise.resolve(BROKEN) });
    expect(await loadList("legs", undefined, deps)).toEqual(BROKEN);
    expect(deps.store.read).not.toHaveBeenCalled();
  });

  it("still works when storage fails", async () => {
    const online = fakeDeps({ store: failingStore(), fetchList: () => Promise.resolve({ ok: true, data: [SQUAT] }) });
    expect(await loadList("legs", undefined, online)).toEqual({ ok: true, data: [SQUAT] });
    expect(await loadList("legs", undefined, fakeDeps({ store: failingStore() }))).toEqual(NETWORK);
  });
});

describe("loadExercise", () => {
  it("uses the copy when the server cannot be reached", async () => {
    expect(await loadExercise("e_1", fakeDeps())).toEqual({ ok: true, data: SQUAT, saved: true });
  });

  it("never hides a server error behind the copy", async () => {
    const deps = fakeDeps({ fetchOne: () => Promise.resolve(BROKEN) });
    expect(await loadExercise("e_1", deps)).toEqual(BROKEN);
  });
});
