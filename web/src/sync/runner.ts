// Runs one training sync at a time, and can cancel it.
import { isAbortError } from "../api/client";
import type { AuthApi } from "../auth/api";
import type { OwnerStore } from "./owner";
import {
  changedDevice,
  endedEarly,
  syncTraining,
  type TrainingOutcome,
  type TrainingPorts,
} from "./trainingSync";

export interface TrainingRunner {
  /** @returns the outcome; while a pass runs, joins it and asks for one more after it. */
  run(): Promise<TrainingOutcome>;
  /** Stops the running pass: sign-out, delete and withdrawn consent. */
  cancel(): void;
}

/** What a runner needs. */
export interface RunnerDeps {
  owner: OwnerStore;
  auth: AuthApi;
  ports: TrainingPorts;
}

type Done = Extract<TrainingOutcome, { kind: "done" }>;

/** One run in flight. `again` asks for one more pass after the current one. */
interface Flight {
  controller: AbortController;
  again: boolean;
}

/**
 * @param deps - the device and the account.
 * @param signal - aborts the pass.
 * @returns the outcome of one pass, after checking who may sync.
 */
async function checkedPass({ owner, auth, ports }: RunnerDeps, signal: AbortSignal): Promise<TrainingOutcome> {
  const link = await owner.read();
  if (link?.training !== true) return { kind: "notAllowed" };
  const user = await auth.me();
  if (!user.ok) return { kind: "failed", error: user.error };
  if (user.data.id !== link.userId) return { kind: "notAllowed" };
  signal.throwIfAborted();
  return syncTraining(ports, link.userId, signal);
}

/**
 * Runs passes until nobody asked for another one.
 * @param deps - the device and the account.
 * @param flight - the run.
 * @returns the last outcome, with what every pass changed on the device.
 */
async function passes(deps: RunnerDeps, flight: Flight): Promise<TrainingOutcome> {
  let done: Done | undefined;
  for (;;) {
    flight.again = false;
    const outcome = await checkedPass(deps, flight.controller.signal);
    // `busy` may be old news: the workout can have finished during the pass.
    if (outcome.kind !== "done" && outcome.kind !== "busy") {
      return endedEarly(outcome, done !== undefined && changedDevice(done));
    }
    if (outcome.kind === "done") done = joined(done, outcome);
    if (!askedAgain(flight)) return done ?? outcome;
  }
}

/**
 * An earlier pass may have changed the device: the screens must hear of it.
 * @param earlier - the outcome so far.
 * @param latest - the pass that just ended.
 * @returns the latest counts, with every change to the device.
 */
function joined(earlier: Done | undefined, latest: Done): Done {
  if (earlier === undefined) return latest;
  return {
    ...latest,
    programsChanged: earlier.programsChanged || latest.programsChanged,
    downloaded: earlier.downloaded + latest.downloaded,
  };
}

/**
 * A function, so TypeScript does not assume the flag is still what was assigned
 * before the `await`.
 * @param flight - the run.
 * @returns true when someone asked for one more pass.
 */
function askedAgain(flight: Flight): boolean {
  return flight.again;
}

/**
 * @param deps - the device and the account.
 * @param flight - the run.
 * @returns the outcome; a cancel gives `stopped`.
 */
async function fly(deps: RunnerDeps, flight: Flight): Promise<TrainingOutcome> {
  try {
    return await passes(deps, flight);
  } catch (cause) {
    if (isAbortError(cause)) return { kind: "stopped" };
    throw cause;
  }
}

/**
 * @param deps - the device and the account.
 * @returns a runner. One per tab is enough: two tabs are safe, because every
 *   upload can repeat and every download is checked as it is written.
 */
export function createTrainingRunner(deps: RunnerDeps): TrainingRunner {
  let current: { flight: Flight; result: Promise<TrainingOutcome> } | undefined;
  return {
    run: () => {
      if (current !== undefined && !current.flight.controller.signal.aborted) {
        current.flight.again = true;
        return current.result;
      }
      const flight = { controller: new AbortController(), again: false };
      const result = fly(deps, flight).finally(() => {
        if (current?.flight === flight) current = undefined;
      });
      current = { flight, result };
      return result;
    },
    cancel: () => {
      current?.flight.controller.abort();
    },
  };
}
