// The device copy of the draft and the profile. Health data: never log it.
// IndexedDB is not encrypted by the app.
import { isActivityLevel, isGoal, isSex, type EnergyInput } from "../energy/types";
import {
  DELETED_PROGRAMS_STORE,
  MEASUREMENTS_STORE,
  PROFILE_STORE,
  PROGRAMS_STORE,
  requestResult,
  SYNC_STORE,
  transactionDone,
  WORKOUTS_STORE,
  withDb,
} from "../storage/db";
import { queueOf } from "../storage/queue";
import { emptyValues } from "./parse";
import {
  isEquipment,
  isExperience,
  isInjury,
  isSessionMinutes,
  isTrainingDays,
  type Draft,
  type DraftValues,
  type SavedProfile,
  type Step,
  type TrainingPrefs,
} from "./types";

const DRAFT_KEY = "draft";
const PROFILE_KEY = "current";

/** What the device holds. */
export interface Stored {
  draft: Draft | undefined;
  profile: SavedProfile | undefined;
}

/** Storage of the profile, so tests can use a fake. */
export interface ProfileStore {
  /** @returns the stored draft and profile. */
  read(): Promise<Stored>;
  /** @param draft - replaces the saved draft. @returns when it is stored. */
  saveDraft(draft: Draft): Promise<void>;
  /** @param profile - replaces the profile and removes the draft. @returns when it is stored. */
  saveProfile(profile: SavedProfile): Promise<void>;
  /** @returns when the draft is gone. */
  discardDraft(): Promise<void>;
  /**
   * Takes body data from the account when it is newer than the device's.
   * The training answers and body fat stay: the server does not have them.
   * @param body - the body data of the account.
   * @param savedAt - when it was saved.
   * @returns false when an open draft stopped it, else true.
   */
  adoptProfile(body: EnergyInput, savedAt: number): Promise<boolean>;
  /** @returns when the profile, draft, measurements, workouts, programs and account link are gone. */
  deleteAll(): Promise<void>;
}

/**
 * @param value - anything read from storage.
 * @returns its properties, or an empty object when it is not an object.
 */
function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

/**
 * @param value - a stored field.
 * @param accepts - the type guard of the field.
 * @returns the value, or "" when it is not accepted.
 */
function choice<T extends string>(value: unknown, accepts: (text: string) => text is T): T | "" {
  return typeof value === "string" && accepts(value) ? value : "";
}

/**
 * @param value - a stored list.
 * @param accepts - the type guard of an item.
 * @returns the accepted items; empty when it is not a list.
 */
function choices<T extends string>(value: unknown, accepts: (text: string) => text is T): T[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is T => typeof item === "string" && accepts(item));
}

/**
 * @param value - a stored text.
 * @returns the text, or "" for anything else, such as a field an older app did not have.
 */
function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * @param value - a stored select value.
 * @param accepts - true for a listed value.
 * @returns the value, or "".
 */
function listed(value: unknown, accepts: (text: string) => boolean): string {
  return typeof value === "string" && accepts(value) ? value : "";
}

/**
 * @param value - a stored number.
 * @returns true for a finite number.
 */
function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * @param value - a stored step.
 * @returns the step, or 1.
 */
function toStep(value: unknown): Step {
  return value === 2 || value === 3 ? value : 1;
}

/**
 * Checks a stored draft: an older version of the app may have written it.
 * @param record - the value read from IndexedDB.
 * @returns the draft with missing fields empty, or undefined when there is none.
 */
export function parseDraftRecord(record: unknown): Draft | undefined {
  const { step, values } = asRecord(record);
  if (typeof values !== "object" || values === null) return undefined;
  const v = asRecord(values);
  const parsed: DraftValues = {
    ...emptyValues(),
    weightKg: text(v["weightKg"]),
    heightCm: text(v["heightCm"]),
    birthYear: text(v["birthYear"]),
    sex: choice(v["sex"], isSex),
    activity: choice(v["activity"], isActivityLevel),
    goal: choice(v["goal"], isGoal),
    trainingDays: listed(v["trainingDays"], isTrainingDays),
    sessionMinutes: listed(v["sessionMinutes"], isSessionMinutes),
    experience: choice(v["experience"], isExperience),
    equipment: choices(v["equipment"], isEquipment),
    bodyFatPercent: text(v["bodyFatPercent"]),
    injuries: choices(v["injuries"], isInjury),
  };
  return { step: toStep(step), values: parsed };
}

/**
 * Checks the shape only. Whether the numbers are still in range this year is
 * the job of estimateEnergy.
 * @param value - the stored body data.
 * @returns the body data, or undefined for a wrong shape.
 */
function parseBody(value: unknown): EnergyInput | undefined {
  const v = asRecord(value);
  const { weightKg, heightCm, birthYear, bodyFatPercent } = v;
  const sex = choice(v["sex"], isSex);
  const activity = choice(v["activity"], isActivityLevel);
  const goal = choice(v["goal"], isGoal);
  if (!isNumber(weightKg) || !isNumber(heightCm) || !isNumber(birthYear)) return undefined;
  if (sex === "" || activity === "" || goal === "") return undefined;
  const fat = isNumber(bodyFatPercent) ? { bodyFatPercent } : {};
  return { weightKg, heightCm, birthYear, sex, activity, goal, ...fat };
}

/**
 * @param value - a stored number from a select.
 * @param accepts - true for a listed value.
 * @returns true when the select can show it.
 */
function isListedNumber(value: unknown, accepts: (text: string) => boolean): value is number {
  return isNumber(value) && accepts(String(value));
}

/**
 * @param value - the stored training answers.
 * @returns the answers; a missing one stays missing.
 */
function parsePrefs(value: unknown): TrainingPrefs {
  const v = asRecord(value);
  const { trainingDays, sessionMinutes } = v;
  const experience = choice(v["experience"], isExperience);
  return {
    ...(isListedNumber(trainingDays, isTrainingDays) ? { trainingDays } : {}),
    ...(isListedNumber(sessionMinutes, isSessionMinutes) ? { sessionMinutes } : {}),
    ...(experience === "" ? {} : { experience }),
    equipment: choices(v["equipment"], isEquipment),
    injuries: choices(v["injuries"], isInjury),
  };
}

/**
 * @param record - the value read from IndexedDB.
 * @returns the profile, or undefined for a missing or wrong shape.
 */
export function parseProfileRecord(record: unknown): SavedProfile | undefined {
  const { body, prefs, savedAt } = asRecord(record);
  const parsed = parseBody(body);
  if (parsed === undefined || !isNumber(savedAt)) return undefined;
  return { body: parsed, prefs: parsePrefs(prefs), savedAt };
}

/**
 * @param db - the open database.
 * @returns both records.
 */
async function readBoth(db: IDBDatabase): Promise<Stored> {
  const store = db.transaction(PROFILE_STORE).objectStore(PROFILE_STORE);
  const [draft, profile] = await Promise.all([
    requestResult<unknown>(store.get(DRAFT_KEY)),
    requestResult<unknown>(store.get(PROFILE_KEY)),
  ]);
  return { draft: parseDraftRecord(draft), profile: parseProfileRecord(profile) };
}

/**
 * Runs one read-write transaction on the profile store.
 * @param factory - the IndexedDB factory.
 * @param work - the requests to make; they commit together or not at all.
 * @returns when the transaction is committed.
 */
function write(factory: IDBFactory, work: (store: IDBObjectStore) => void): Promise<void> {
  return withDb(factory, (db) => {
    const tx = db.transaction(PROFILE_STORE, "readwrite");
    work(tx.objectStore(PROFILE_STORE));
    return transactionDone(tx);
  });
}

/**
 * The read and the write share one transaction, so a save by the form cannot
 * slip in between and be overwritten.
 * @param db - the open database.
 * @param body - the body data of the account.
 * @param savedAt - when it was saved.
 * @returns false when there is a draft, else true.
 */
async function adopt(db: IDBDatabase, body: EnergyInput, savedAt: number): Promise<boolean> {
  const tx = db.transaction(PROFILE_STORE, "readwrite");
  const done = transactionDone(tx);
  const store = tx.objectStore(PROFILE_STORE);
  const [draft, record] = await Promise.all([
    requestResult<unknown>(store.get(DRAFT_KEY)),
    requestResult<unknown>(store.get(PROFILE_KEY)),
  ]);
  const current = parseProfileRecord(record);
  const blocked = parseDraftRecord(draft) !== undefined;
  if (!blocked && (current === undefined || current.savedAt < savedAt)) {
    const fat = current?.body.bodyFatPercent;
    const profile: SavedProfile = {
      body: fat === undefined ? body : { ...body, bodyFatPercent: fat },
      prefs: current?.prefs ?? { equipment: [], injuries: [] },
      savedAt,
    };
    store.put(profile, PROFILE_KEY);
  }
  await done;
  return !blocked;
}

/**
 * Clears every store with health or personal data in one transaction, so
 * "delete" can never be half done. Exercise lists are neither and stay.
 * @param db - the open database.
 * @returns when the transaction is committed.
 */
function clearHealthData(db: IDBDatabase): Promise<void> {
  const names = [
    PROFILE_STORE,
    MEASUREMENTS_STORE,
    WORKOUTS_STORE,
    PROGRAMS_STORE,
    DELETED_PROGRAMS_STORE,
    SYNC_STORE,
  ];
  const tx = db.transaction(names, "readwrite");
  for (const name of names) tx.objectStore(name).clear();
  return transactionDone(tx);
}

/**
 * @param factory - `indexedDB` in the browser; a fake one in tests.
 * @returns the store kept in IndexedDB.
 */
export function indexedDbProfileStore(factory: IDBFactory): ProfileStore {
  return {
    read: () => withDb(factory, readBoth),
    saveDraft: (draft) =>
      write(factory, (store) => {
        store.put(draft, DRAFT_KEY);
      }),
    saveProfile: (profile) =>
      write(factory, (store) => {
        store.put(profile, PROFILE_KEY);
        store.delete(DRAFT_KEY);
      }),
    discardDraft: () =>
      write(factory, (store) => {
        store.delete(DRAFT_KEY);
      }),
    adoptProfile: (body, savedAt) => withDb(factory, (db) => adopt(db, body, savedAt)),
    // Through the queue, so a waiting workout write cannot run after the clear.
    deleteAll: () => queueOf(factory)(() => withDb(factory, clearHealthData)),
  };
}
