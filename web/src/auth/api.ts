// Calls of the account endpoints. The session is an HttpOnly cookie, so no
// token ever appears in this code: the browser sends it by itself.
import { isRecord, request } from "../api/client";
import type { ApiResult } from "../exercises/types";

/** The signed-in account. */
export interface User {
  id: string;
  username: string;
}

/** What the sign-in form holds. */
export interface Credentials {
  username: string;
  password: string;
}

/**
 * @param body - parsed JSON.
 * @returns the User, or undefined for a wrong shape.
 */
function parseUser(body: unknown): User | undefined {
  if (!isRecord(body)) return undefined;
  const { id, username } = body;
  if (typeof id !== "string" || typeof username !== "string") return undefined;
  return { id, username };
}

/**
 * For answers without a body (204): there is nothing to check.
 * @returns true.
 */
export function noBody(): true {
  return true;
}

/**
 * @param path - the endpoint.
 * @param body - sent as JSON; omit for none.
 * @returns the options of a POST request.
 */
function post(body?: unknown): RequestInit {
  if (body === undefined) return { method: "POST" };
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

/** The account calls, as one object so a test can pass a fake. */
export interface AuthApi {
  /** @returns the signed-in user, or the error `unauthorized`. */
  me(): Promise<ApiResult<User>>;
  /** @param input - name and password. @returns the user, now signed in. */
  signIn(input: Credentials): Promise<ApiResult<User>>;
  /** @param input - name and password. @returns the new user, signed in. */
  signUp(input: Credentials): Promise<ApiResult<User>>;
  /** @returns when this session has ended. */
  signOut(): Promise<ApiResult<true>>;
  /** @returns when every session of the user has ended. */
  signOutAll(): Promise<ApiResult<true>>;
  /** @param password - asked again. @returns when the account is gone. */
  deleteAccount(password: string): Promise<ApiResult<true>>;
}

export const authApi: AuthApi = {
  me: () => request("/me", {}, parseUser),
  signIn: (input) => request("/auth/login", post(input), parseUser),
  signUp: (input) => request("/auth/signup", post(input), parseUser),
  signOut: () => request("/auth/logout", post(), noBody),
  signOutAll: () => request("/auth/logout-all", post(), noBody),
  deleteAccount: (password) => request("/me/delete", post({ password }), noBody),
};
