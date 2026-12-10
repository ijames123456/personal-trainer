// The only code that sends body data to the server. The fields are listed one
// by one on purpose: body fat, injuries and training answers must not leak in
// because a type grew a property.
import { isRecord, request } from "../api/client";
import { isActivityLevel, isGoal, isSex, type EnergyInput } from "../energy/types";
import type { ApiResult } from "../exercises/types";

/** The profile as the account keeps it. */
export interface RemoteProfile {
  body: EnergyInput;
  /** Milliseconds since 1970. */
  savedAt: number;
}

/**
 * @param profile - body data and save time.
 * @returns the JSON of the request: exactly the seven fields of the API.
 */
export function toWire({ body, savedAt }: RemoteProfile) {
  return {
    weight_kg: body.weightKg,
    height_cm: body.heightCm,
    birth_year: body.birthYear,
    sex: body.sex,
    activity_level: body.activity,
    goal: body.goal,
    saved_at: savedAt,
  };
}

/**
 * @param json - parsed JSON of an answer.
 * @returns the profile, or undefined for a wrong shape.
 */
export function parseRemoteProfile(json: unknown): RemoteProfile | undefined {
  if (!isRecord(json)) return undefined;
  const { weight_kg: weightKg, height_cm: heightCm, birth_year: birthYear, saved_at: savedAt } = json;
  const { sex, activity_level: activity, goal } = json;
  if (typeof weightKg !== "number" || typeof heightCm !== "number") return undefined;
  if (typeof birthYear !== "number" || typeof savedAt !== "number") return undefined;
  if (typeof sex !== "string" || !isSex(sex)) return undefined;
  if (typeof activity !== "string" || !isActivityLevel(activity)) return undefined;
  if (typeof goal !== "string" || !isGoal(goal)) return undefined;
  return { body: { weightKg, heightCm, birthYear, sex, activity, goal }, savedAt };
}

/** The profile calls, as one object so a test can pass a fake. */
export interface ProfileApi {
  /** @returns the account's profile, or the error `not_found`. */
  get(): Promise<ApiResult<RemoteProfile>>;
  /** @param profile - the device's profile. @returns the one that won. */
  put(profile: RemoteProfile): Promise<ApiResult<RemoteProfile>>;
}

export const profileApi: ProfileApi = {
  get: () => request("/me/profile", {}, parseRemoteProfile),
  put: (profile) =>
    request(
      "/me/profile",
      { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(toWire(profile)) },
      parseRemoteProfile,
    ),
};
