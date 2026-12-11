// @vitest-environment node
// The sync against a real device store (fake IndexedDB) and a fake account.
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import type { ApiResult } from "../exercises/types";
import { indexedDbProfileStore } from "../profile/store";
import { DB_NAME, PROGRAMS_STORE, requestResult, withDb, WORKOUTS_STORE } from "../storage/db";
import { indexedDbWorkoutStore } from "../workouts/store";
import { indexedDbOwnerStore } from "./owner";
import type { TrainingApi } from "./trainingApi";
import { indexedDbTrainingStore } from "./trainingStore";
import { syncTraining } from "./trainingSync";
import { inProgress, program, programId, workout, workoutId } from "./trainingTestData";
import { MAX_CLOCK_SKEW_MS, type RemoteProgram, type UploadResult } from "./trainingWire";

const USER = "u_1";
const NOW = 1_000_000;

/**
 * @param data - the answer.
 * @returns a successful call.
 */
function ok<T>(data: T): Promise<ApiResult<T>> {
  return Promise.resolve({ ok: true, data });
}

/**
 * @param code - the error code.
 * @returns a failed call.
 */
function fail<T>(code: string): Promise<ApiResult<T>> {
  return Promise.resolve({ ok: false, error: { code, message: code } });
}

/**
 * @param ids - the workouts the account holds.
 * @param programs - its programs and tombstones.
 * @returns a fake account that accepts everything.
 */
function fakeApi(ids: string[] = [], programs: RemoteProgram[] = []) {
  return {
    workoutIds: vi.fn<TrainingApi["workoutIds"]>(() => ok(ids)),
    workouts: vi.fn<TrainingApi["workouts"]>((wanted) =>
      ok({ items: wanted.map((id) => workout(Number(`0x${id.slice(2)}`))), refused: [] }),
    ),
    upload: vi.fn<TrainingApi["upload"]>((batch) =>
      ok(batch.map(({ id }): UploadResult => ({ id, status: "created" }))),
    ),
    programs: vi.fn<TrainingApi["programs"]>(() => ok({ items: programs, refused: [] })),
    putProgram: vi.fn<TrainingApi["putProgram"]>((local) =>
      ok<RemoteProgram>(
        local.kind === "live"
          ? { kind: "live", program: local.program }
          : { kind: "deleted", ...local.tombstone },
      ),
    ),
  };
}

/**
 * @returns a device whose account agreed to the training sync.
 */
async function device() {
  const factory = new IDBFactory();
  await indexedDbOwnerStore(factory).agree(USER, "training");
  return { factory, local: indexedDbWorkoutStore(factory), store: indexedDbTrainingStore(factory) };
}

/**
 * @param factory - the device.
 * @param api - the account.
 * @param signal - aborts the pass.
 * @returns the outcome of one pass.
 */
function sync(factory: IDBFactory, api: TrainingApi, signal = new AbortController().signal) {
  return syncTraining({ api, store: indexedDbTrainingStore(factory), now: () => NOW }, USER, signal);
}

/**
 * @param factory - the device.
 * @param name - the object store.
 * @returns how many records it holds.
 */
function count(factory: IDBFactory, name: string): Promise<number> {
  return withDb(factory, (db) => requestResult(db.transaction(name).objectStore(name).count()));
}

describe("training sync: workouts", () => {
  it("sends only finished workouts the account lacks, and fetches the others", async () => {
    const { factory, local } = await device();
    await local.saveWorkout(workout(1));
    await local.saveWorkout(workout(2));
    const api = fakeApi([workoutId(2), workoutId(3)]);
    expect(await sync(factory, api)).toMatchObject({ kind: "done", uploaded: 1, downloaded: 1 });
    expect(api.upload.mock.calls[0]?.[0].map((sent) => sent.id)).toEqual([workoutId(1)]);
    expect(api.workouts.mock.calls[0]?.[0]).toEqual([workoutId(3)]);
    expect(await count(factory, WORKOUTS_STORE)).toBe(3);
  });

  it("does nothing while a workout is in progress", async () => {
    const { factory, local } = await device();
    await local.saveWorkout(inProgress(1));
    const api = fakeApi();
    expect(await sync(factory, api)).toEqual({ kind: "busy" });
    expect(api.workoutIds).not.toHaveBeenCalled();
  });

  it("counts each upload answer", async () => {
    const { factory, local } = await device();
    for (const n of [1, 2, 3, 4]) await local.saveWorkout(workout(n));
    await local.saveWorkout(workout(NOW + MAX_CLOCK_SKEW_MS + 1));
    const api = fakeApi();
    api.upload.mockImplementation(() =>
      ok<UploadResult[]>([
        { id: "", status: "exists" },
        { id: "", status: "conflict" },
        { id: "", status: "invalid" },
        { id: "", status: "invalid" },
      ]),
    );
    expect(await sync(factory, api)).toMatchObject({ uploaded: 1, conflicts: 1, waiting: 1, rejected: 2 });
    expect(api.upload.mock.calls[0]?.[0]).toHaveLength(4);
  });

  it("is not blocked by an old unfinished workout under a newer finished one", async () => {
    const { factory, local } = await device();
    await local.saveWorkout(inProgress(1));
    await local.saveWorkout(workout(2));
    expect(await sync(factory, fakeApi())).toMatchObject({ kind: "done", uploaded: 1 });
  });

  it("says that the device changed when a later step fails", async () => {
    const { factory } = await device();
    const api = fakeApi([workoutId(1)]);
    api.programs.mockImplementation(() => fail("internal"));
    expect(await sync(factory, api)).toMatchObject({ kind: "failed", changed: true });
  });

  it("downloads in groups of 20 and leaves one that starts in the future", async () => {
    const { factory } = await device();
    const ids = Array.from({ length: 21 }, (_, index) => workoutId(index + 1));
    const api = fakeApi([...ids, workoutId(NOW + 1)]);
    expect(await sync(factory, api)).toMatchObject({ downloaded: 21, waiting: 1 });
    expect(api.workouts.mock.calls.map(([group]) => group.length)).toEqual([20, 2]);
  });

  it("stops on an error and keeps what is done", async () => {
    const { factory, local } = await device();
    await local.saveWorkout(workout(1));
    const api = fakeApi();
    api.programs.mockImplementation(() => fail("unauthorized"));
    expect(await sync(factory, api)).toMatchObject({ kind: "failed", error: { code: "unauthorized" } });
    expect(api.upload).toHaveBeenCalledOnce();
  });

  it("writes nothing after the data was deleted", async () => {
    const { factory } = await device();
    const api = fakeApi([workoutId(1)]);
    api.workouts.mockImplementation(async () => {
      await indexedDbProfileStore(factory).deleteAll();
      return { ok: true, data: { items: [workout(1)], refused: [] } };
    });
    expect(await sync(factory, api)).toEqual({ kind: "stopped" });
    expect(await count(factory, WORKOUTS_STORE)).toBe(0);
  });

  it("stops at the next write when the consent is withdrawn", async () => {
    const { factory } = await device();
    const api = fakeApi([workoutId(1)]);
    api.workouts.mockImplementation(async () => {
      await indexedDbOwnerStore(factory).withdraw("training");
      return { ok: true, data: { items: [workout(1)], refused: [] } };
    });
    expect(await sync(factory, api)).toEqual({ kind: "stopped" });
    expect(await count(factory, WORKOUTS_STORE)).toBe(0);
  });

  it("sends nothing after the consent is withdrawn", async () => {
    const { factory, local } = await device();
    await local.saveWorkout(workout(1));
    await local.saveProgram(program(5));
    const api = fakeApi();
    api.workoutIds.mockImplementation(async () => {
      await indexedDbOwnerStore(factory).withdraw("training");
      return { ok: true, data: [] };
    });
    expect(await sync(factory, api)).toEqual({ kind: "stopped" });
    expect(api.upload).not.toHaveBeenCalled();
    expect(api.putProgram).not.toHaveBeenCalled();
  });

  it("writes nothing when a workout was started during the download", async () => {
    const { factory, local } = await device();
    const api = fakeApi([workoutId(1)]);
    api.workouts.mockImplementation(async () => {
      await local.saveWorkout(inProgress(2));
      return { ok: true, data: { items: [workout(1)], refused: [] } };
    });
    expect(await sync(factory, api)).toEqual({ kind: "busy" });
    expect(await count(factory, WORKOUTS_STORE)).toBe(1);
  });

  it("rejects with an AbortError when cancelled, before the next request", async () => {
    const { factory } = await device();
    const controller = new AbortController();
    const api = fakeApi();
    api.workoutIds.mockImplementation(() => {
      controller.abort();
      return ok<string[]>([]);
    });
    await expect(sync(factory, api, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(api.programs).not.toHaveBeenCalled();
  });
});

describe("training sync: programs", () => {
  it("sends the device's newer copy", async () => {
    const { factory, local } = await device();
    await local.saveProgram(program(5, "new"));
    const api = fakeApi([], [{ kind: "live", program: program(4, "old") }]);
    await sync(factory, api);
    expect(api.putProgram.mock.calls[0]?.[0]).toEqual({ kind: "live", program: program(5, "new") });
  });

  it("takes the account's copy when it is newer, or as new", async () => {
    for (const time of [6, 5]) {
      const { factory, local } = await device();
      await local.saveProgram(program(5, "mine"));
      const api = fakeApi([], [{ kind: "live", program: program(time, "theirs") }]);
      expect(await sync(factory, api)).toMatchObject({ programsChanged: true });
      expect(await local.programs()).toEqual([program(time, "theirs")]);
      expect(api.putProgram).not.toHaveBeenCalled();
    }
  });

  it("keeps an edit made while the program was being sent", async () => {
    const { factory, local } = await device();
    await local.saveProgram(program(5, "sent"));
    const api = fakeApi();
    api.putProgram.mockImplementation(async () => {
      await local.saveProgram(program(9, "edited"));
      return { ok: true, data: { kind: "live", program: program(5, "sent") } };
    });
    await sync(factory, api);
    expect(await local.programs()).toEqual([program(9, "edited")]);
  });

  it("tells the account about a deletion, and takes one from it", async () => {
    const first = await device();
    await first.local.saveProgram(program(5));
    await first.local.deleteProgram(programId(1), 7);
    const api = fakeApi([], [{ kind: "live", program: program(5) }]);
    await sync(first.factory, api);
    expect(api.putProgram.mock.calls[0]?.[0]).toEqual({
      kind: "deleted",
      tombstone: { id: programId(1), updatedAt: 7 },
    });

    const second = await device();
    await second.local.saveProgram(program(5));
    await sync(second.factory, fakeApi([], [{ kind: "deleted", id: programId(1), updatedAt: 7 }]));
    expect(await count(second.factory, PROGRAMS_STORE)).toBe(0);
  });

  it("leaves a program alone when the account's copy cannot be read", async () => {
    const { factory, local } = await device();
    await local.saveProgram(program(5));
    const api = fakeApi();
    api.programs.mockImplementation(() => ok({ items: [], refused: [programId(1)] }));
    expect(await sync(factory, api)).toMatchObject({ kind: "done", rejected: 1 });
    expect(api.putProgram).not.toHaveBeenCalled();
  });

  it("goes on after the server refuses one program", async () => {
    const { factory, local } = await device();
    await local.saveProgram(program(5));
    await local.saveProgram({ ...program(5, "B"), id: programId(2) });
    const api = fakeApi();
    api.putProgram.mockImplementation(() => fail("validation"));
    expect(await sync(factory, api)).toMatchObject({ kind: "done", rejected: 2 });
  });
});

describe("training sync: device", () => {
  it("dates a deletion after the copy it deletes, even with a slow clock", async () => {
    const { local, store } = await device();
    await local.saveProgram(program(50));
    await local.deleteProgram(programId(1), 10);
    expect((await store.snapshot()).tombstones).toEqual([{ id: programId(1), updatedAt: 51 }]);
  });

  it("forgets the deletions with delete my data", async () => {
    const { factory, local, store } = await device();
    await local.saveProgram(program(5));
    await local.deleteProgram(programId(1), 7);
    await indexedDbProfileStore(factory).deleteAll();
    expect((await store.snapshot()).tombstones).toEqual([]);
  });

  it("upgrades a version 6 database and keeps the programs", async () => {
    const factory = new IDBFactory();
    const request = factory.open(DB_NAME, 6);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(WORKOUTS_STORE, { keyPath: "id" }).createIndex("startedAt", "startedAt");
      request.result.createObjectStore(PROGRAMS_STORE, { keyPath: "id" }).put(program(5));
    };
    (await requestResult(request)).close();
    expect((await indexedDbTrainingStore(factory).snapshot()).programs).toEqual([program(5)]);
  });
});
