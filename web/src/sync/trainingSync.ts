// Brings the workouts and programs of the device and the account together.
// Every step can be repeated: a lost connection leaves the rest for next time.
import type { ApiError, ApiResult } from "../exercises/types";
import type { LocalProgram, TrainingApi } from "./trainingApi";
import type { TrainingSnapshot, TrainingStore, WriteResult } from "./trainingStore";
import {
  isWithinSkew,
  MAX_BATCH,
  MAX_CLOCK_SKEW_MS,
  uploadBatches,
  type FinishedWorkout,
  type RemoteProgram,
  type UploadResult,
} from "./trainingWire";

/** Counts of one pass; never IDs or names. */
export interface TrainingCounts {
  uploaded: number;
  downloaded: number;
  programsChanged: boolean;
  /** Dated more than a day ahead: kept for a later pass. */
  waiting: number;
  /** Refused by the server's rules. */
  rejected: number;
  /** The account holds other content under the same ID. */
  conflicts: number;
}

export type TrainingOutcome =
  | ({ kind: "done" } & TrainingCounts)
  | { kind: "busy" }
  | { kind: "notAllowed" }
  | { kind: "stopped" }
  | { kind: "failed"; error: ApiError };

/** What a sync works on. `now` is the device clock. */
export interface TrainingPorts {
  api: TrainingApi;
  store: TrainingStore;
  now: () => number;
}

/** One pass: what its steps share. */
interface Pass extends TrainingPorts {
  userId: string;
  signal: AbortSignal;
  counts: TrainingCounts;
}

/** Ends a pass early; `syncTraining` turns it into an outcome. */
class Halt extends Error {
  readonly outcome: TrainingOutcome;

  /** @param outcome - how the pass ends. */
  constructor(outcome: TrainingOutcome) {
    super("training sync stopped");
    this.outcome = outcome;
  }
}

/**
 * @param result - the answer of a call.
 * @returns its data; ends the pass on an error.
 */
function unwrap<T>(result: ApiResult<T>): T {
  if (!result.ok) throw new Halt({ kind: "failed", error: result.error });
  return result.data;
}

/**
 * @param result - whether the device took a write; ends the pass when not.
 */
function checkWrite(result: WriteResult) {
  if (result === "blocked") throw new Halt({ kind: "stopped" });
  if (result === "busy") throw new Halt({ kind: "busy" });
}

/**
 * Checked before every request that sends data: the consent may have been
 * withdrawn, or the data deleted, since the pass started.
 * @param pass - the pass.
 */
async function checkMaySend(pass: Pass) {
  const allowed = await pass.store.allowed(pass.userId);
  pass.signal.throwIfAborted();
  if (!allowed) throw new Halt({ kind: "stopped" });
}

/**
 * @param counts - the counts to add to.
 * @param result - the server's answer for one workout.
 */
function tally(counts: TrainingCounts, { status }: UploadResult) {
  if (status === "created" || status === "exists") counts.uploaded += 1;
  else if (status === "conflict") counts.conflicts += 1;
  // Future dates were filtered out before sending, so this is a broken rule.
  else counts.rejected += 1;
}

/**
 * @param pass - the pass.
 * @param batch - at most 20 workouts.
 */
async function uploadBatch(pass: Pass, batch: FinishedWorkout[]) {
  await checkMaySend(pass);
  const results = unwrap(await pass.api.upload(batch, pass.signal));
  for (const result of results) tally(pass.counts, result);
}

/**
 * @param pass - the pass.
 * @param finished - the finished workouts of the device.
 * @param remoteIds - what the account holds.
 */
async function uploadWorkouts(pass: Pass, finished: FinishedWorkout[], remoteIds: ReadonlySet<string>) {
  const missing = finished.filter((workout) => !remoteIds.has(workout.id));
  const ready = missing.filter((workout) => isWithinSkew(workout, pass.now()));
  pass.counts.waiting += missing.length - ready.length;
  for (const batch of uploadBatches(ready)) await uploadBatch(pass, batch);
}

/**
 * @param pass - the pass.
 * @param ids - at most 20 workouts the device lacks.
 */
async function downloadGroup(pass: Pass, ids: string[]) {
  pass.signal.throwIfAborted();
  const wanted = new Set(ids);
  const found = unwrap(await pass.api.workouts(ids, pass.signal));
  // One that starts in the future waits: the next workout started here must be
  // the newest, which is how the screen finds the one in progress.
  const asked = found.items.filter((workout) => wanted.has(workout.id));
  const usable = asked.filter((workout) => workout.startedAt <= pass.now());
  pass.counts.waiting += asked.length - usable.length;
  pass.counts.rejected += found.refused.length;
  pass.signal.throwIfAborted();
  const { result, added } = await pass.store.addWorkouts(pass.userId, usable);
  checkWrite(result);
  pass.counts.downloaded += added;
}

/**
 * @param pass - the pass.
 * @param localIds - what the device holds.
 * @param remoteIds - what the account holds.
 */
async function downloadWorkouts(pass: Pass, localIds: readonly string[], remoteIds: readonly string[]) {
  const have = new Set(localIds);
  const missing = remoteIds.filter((id) => !have.has(id));
  for (let start = 0; start < missing.length; start += MAX_BATCH) {
    await downloadGroup(pass, missing.slice(start, start + MAX_BATCH));
  }
}

/**
 * @param local - the device's copy, live or deleted.
 * @returns when it was last changed.
 */
function localTime(local: LocalProgram): number {
  return local.kind === "live" ? local.program.updatedAt : local.tombstone.updatedAt;
}

/**
 * @param remote - the account's copy.
 * @returns when it was last changed.
 */
function remoteTime(remote: RemoteProgram): number {
  return remote.kind === "live" ? remote.program.updatedAt : remote.updatedAt;
}

/**
 * @param local - the device's copy.
 * @param remote - the account's copy.
 * @returns true when both say the same, so nothing has to be written.
 */
function isSame(local: LocalProgram, remote: RemoteProgram): boolean {
  if (localTime(local) !== remoteTime(remote) || local.kind !== remote.kind) return false;
  if (local.kind !== "live" || remote.kind !== "live") return true;
  return JSON.stringify(local.program) === JSON.stringify(remote.program);
}

/**
 * @param pass - the pass.
 * @param remote - the copy to write to the device.
 */
async function takeProgram(pass: Pass, remote: RemoteProgram) {
  pass.signal.throwIfAborted();
  const { result, changed } = await pass.store.applyProgram(pass.userId, remote);
  checkWrite(result);
  if (changed) pass.counts.programsChanged = true;
}

/**
 * @param pass - the pass.
 * @param local - a copy newer than the account's.
 */
async function sendProgram(pass: Pass, local: LocalProgram) {
  if (localTime(local) > pass.now() + MAX_CLOCK_SKEW_MS) {
    pass.counts.waiting += 1;
    return;
  }
  await checkMaySend(pass);
  const answer = await pass.api.putProgram(local, pass.signal);
  // One refused program must not stop the others.
  if (!answer.ok && answer.error.code === "validation") {
    pass.counts.rejected += 1;
    return;
  }
  await takeProgram(pass, unwrap(answer));
}

/**
 * Newer wins; a tie keeps the account's copy, as the server does.
 * @param pass - the pass.
 * @param local - the device's copy, if any.
 * @param remote - the account's copy, if any.
 */
async function mergeProgram(pass: Pass, local: LocalProgram | undefined, remote: RemoteProgram | undefined) {
  if (local === undefined) {
    // A deletion of something this device never had needs no write.
    if (remote?.kind === "live") await takeProgram(pass, remote);
    return;
  }
  if (remote === undefined || localTime(local) > remoteTime(remote)) {
    await sendProgram(pass, local);
    return;
  }
  if (!isSame(local, remote)) await takeProgram(pass, remote);
}

/**
 * @param snapshot - the device.
 * @returns each program ID with its newest local copy.
 */
function localPrograms({ programs, tombstones }: TrainingSnapshot): Map<string, LocalProgram> {
  const found = new Map<string, LocalProgram>(
    tombstones.map((tombstone) => [tombstone.id, { kind: "deleted", tombstone }]),
  );
  for (const program of programs) {
    const deleted = found.get(program.id);
    if (deleted === undefined || program.updatedAt > localTime(deleted)) {
      found.set(program.id, { kind: "live", program });
    }
  }
  return found;
}

/**
 * @param pass - the pass.
 * @param snapshot - the device.
 */
async function syncPrograms(pass: Pass, snapshot: TrainingSnapshot) {
  pass.signal.throwIfAborted();
  const remote = unwrap(await pass.api.programs(pass.signal));
  const there = new Map(remote.items.map((copy) => [copy.kind === "live" ? copy.program.id : copy.id, copy]));
  const here = localPrograms(snapshot);
  // Leave a program alone when the account's copy cannot be read.
  pass.counts.rejected += remote.refused.length;
  for (const id of remote.refused) here.delete(id);
  for (const id of new Set([...here.keys(), ...there.keys()])) {
    await mergeProgram(pass, here.get(id), there.get(id));
  }
}

/**
 * @param pass - the pass.
 * @returns the outcome of a pass that ran to its end.
 */
async function runPass(pass: Pass): Promise<TrainingOutcome> {
  const snapshot = await pass.store.snapshot();
  // Nothing is sent or fetched while the user trains.
  if (snapshot.inProgress) return { kind: "busy" };
  pass.signal.throwIfAborted();
  const remoteIds = unwrap(await pass.api.workoutIds(pass.signal));
  await uploadWorkouts(pass, snapshot.finished, new Set(remoteIds));
  await downloadWorkouts(pass, snapshot.workoutIds, remoteIds);
  await syncPrograms(pass, snapshot);
  return { kind: "done", ...pass.counts };
}

/**
 * One pass for an account already checked against `GET /me`.
 * @param ports - the device and the account.
 * @param userId - the signed-in account.
 * @param signal - aborts the pass; the promise then rejects with an AbortError.
 * @returns what happened. It rejects also when the device storage fails.
 */
export async function syncTraining(ports: TrainingPorts, userId: string, signal: AbortSignal): Promise<TrainingOutcome> {
  const counts = { uploaded: 0, downloaded: 0, programsChanged: false, waiting: 0, rejected: 0, conflicts: 0 };
  try {
    return await runPass({ ...ports, userId, signal, counts });
  } catch (cause) {
    if (cause instanceof Halt) return cause.outcome;
    throw cause;
  }
}
