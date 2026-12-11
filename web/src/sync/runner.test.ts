// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { AuthApi, User } from "../auth/api";
import type { ApiResult } from "../exercises/types";
import type { Link, OwnerStore } from "./owner";
import { createTrainingRunner } from "./runner";
import type { TrainingStore } from "./trainingStore";

const EMPTY = { inProgress: false, finished: [], workoutIds: [], programs: [], tombstones: [] };

/**
 * @param link - what the device agreed to.
 * @param user - who is signed in.
 * @returns fake dependencies with nothing to sync.
 */
function deps(link: Link | undefined, user: User = { id: "u_1", username: "ann" }) {
  const ok = <T>(data: T) => Promise.resolve<ApiResult<T>>({ ok: true, data });
  const owner: OwnerStore = {
    read: () => Promise.resolve(link),
    agree: () => Promise.resolve(),
    withdraw: () => Promise.resolve(),
  };
  const auth = { me: vi.fn<AuthApi["me"]>(() => ok(user)) } as unknown as AuthApi;
  const api = {
    workoutIds: vi.fn(() => ok<string[]>([])),
    workouts: vi.fn(() => ok({ items: [], refused: [] })),
    upload: vi.fn(() => ok([])),
    programs: vi.fn(() => ok({ items: [], refused: [] })),
    putProgram: vi.fn(),
  };
  const store: TrainingStore = {
    allowed: () => Promise.resolve(true),
    snapshot: () => Promise.resolve(EMPTY),
    addWorkouts: () => Promise.resolve({ result: "ok", added: 0 }),
    applyProgram: () => Promise.resolve({ result: "ok", changed: false }),
  };
  return { owner, auth, api, ports: { api, store, now: () => 0 } };
}

const AGREED: Link = { userId: "u_1", profile: false, training: true };

describe("training runner", () => {
  it("sends nothing without the training consent", async () => {
    const fake = deps({ userId: "u_1", profile: true, training: false });
    expect(await createTrainingRunner(fake).run()).toEqual({ kind: "notAllowed" });
    expect(fake.api.workoutIds).not.toHaveBeenCalled();
  });

  it("sends nothing to another account", async () => {
    const fake = deps(AGREED, { id: "u_2", username: "bob" });
    expect(await createTrainingRunner(fake).run()).toEqual({ kind: "notAllowed" });
    expect(fake.api.workoutIds).not.toHaveBeenCalled();
  });

  it("runs one pass at a time, and one more for what was asked meanwhile", async () => {
    const fake = deps(AGREED);
    const runner = createTrainingRunner(fake);
    const all = await Promise.all([runner.run(), runner.run(), runner.run()]);
    expect(all.map((outcome) => outcome.kind)).toEqual(["done", "done", "done"]);
    expect(fake.api.workoutIds).toHaveBeenCalledTimes(2);
  });

  it("runs the extra pass also when the first one found a workout in progress", async () => {
    const fake = deps(AGREED);
    const snapshot = vi.fn<TrainingStore["snapshot"]>(() => Promise.resolve(EMPTY));
    snapshot.mockResolvedValueOnce({ ...EMPTY, inProgress: true });
    fake.ports.store.snapshot = snapshot;
    const runner = createTrainingRunner(fake);
    const [first] = await Promise.all([runner.run(), runner.run()]);
    expect(first.kind).toBe("done");
    expect(snapshot).toHaveBeenCalledTimes(2);
  });

  it("stops when cancelled, and can run again", async () => {
    const fake = deps(AGREED);
    const runner = createTrainingRunner(fake);
    const first = runner.run();
    runner.cancel();
    const second = runner.run();
    expect(await first).toEqual({ kind: "stopped" });
    expect((await second).kind).toBe("done");
  });
});
