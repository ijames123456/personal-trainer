import { afterEach, describe, expect, it, vi } from "vitest";
import { loadExercise, loadList, READ_TIMEOUT_MS, type Deps } from "./offline";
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

/**
 * A request that never answers; like fetch, it rejects when aborted.
 * @param signal - the signal of the request.
 * @returns a promise that only ever rejects.
 */
function hang(signal: AbortSignal | undefined): Promise<never> {
  return new Promise((_resolve, reject) => {
    signal?.addEventListener("abort", () => {
      reject(new DOMException("aborted", "AbortError"));
    });
  });
}

// Also after a failed test, so fake timers never leak into the next one.
afterEach(() => {
  vi.useRealTimers();
});

describe("loadList", () => {
  it("saves what the API answered", async () => {
    const deps = fakeDeps({ fetchList: () => Promise.resolve({ ok: true, data: [SQUAT] }) });
    expect(await loadList("legs", undefined, deps)).toEqual({ ok: true, data: [SQUAT] });
    expect(deps.store.save).toHaveBeenCalledWith("legs", { items: [SQUAT], savedAt: 5000 });
  });

  it("uses the copy when the server cannot be reached", async () => {
    const deps = fakeDeps();
    expect(await loadList("legs", undefined, deps)).toEqual({ ok: true, data: [SQUAT], savedAt: 1000 });
    expect(deps.store.read).toHaveBeenCalledWith("legs");
  });

  it("uses the copy when the server does not answer in time", async () => {
    vi.useFakeTimers();
    const loading = loadList("legs", undefined, fakeDeps({ fetchList: (_group, signal) => hang(signal) }));
    await vi.advanceTimersByTimeAsync(READ_TIMEOUT_MS);
    expect(await loading).toEqual({ ok: true, data: [SQUAT], savedAt: 1000 });
  });

  it("lets the caller's abort through instead of using the copy", async () => {
    const controller = new AbortController();
    const deps = fakeDeps({ fetchList: (_group, signal) => hang(signal) });
    const loading = loadList("legs", controller.signal, deps);
    controller.abort();
    await expect(loading).rejects.toMatchObject({ name: "AbortError" });
    expect(deps.store.read).not.toHaveBeenCalled();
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
    const deps = fakeDeps();
    expect(await loadExercise("e_1", deps)).toEqual({ ok: true, data: SQUAT, saved: true });
    expect(deps.store.find).toHaveBeenCalledWith("e_1");
  });

  it("shows the network error when there is no copy", async () => {
    const deps = fakeDeps();
    deps.store.find = () => Promise.resolve(undefined);
    expect(await loadExercise("e_1", deps)).toEqual(NETWORK);
  });

  it("never hides a server error behind the copy", async () => {
    const deps = fakeDeps({ fetchOne: () => Promise.resolve(BROKEN) });
    expect(await loadExercise("e_1", deps)).toEqual(BROKEN);
  });
});
