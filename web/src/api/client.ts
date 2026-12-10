import type { ApiError, ApiResult, FieldError } from "../exercises/types";

/** Base URL of the API. In dev, `/api` is proxied by Vite to the Go server. */
// import.meta.env values are typed `any` by Vite, so read it as unknown and check.
const envBase: unknown = import.meta.env["VITE_API_BASE"];
const API_BASE = typeof envBase === "string" ? envBase : "/api";

/**
 * Type guard for plain objects, so we can read keys of `unknown` JSON safely.
 * @param value - anything parsed from JSON.
 * @returns true when value is a non-null, non-array object.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * @param value - one item of `fields`.
 * @returns true for an object with a text field and message.
 */
function isFieldError(value: unknown): value is FieldError {
  return isRecord(value) && typeof value["field"] === "string" && typeof value["message"] === "string";
}

/**
 * Reads the server error envelope `{"error":{"code","field"?,"message","fields"?}}`.
 * @param body - parsed JSON of an error response.
 * @returns the ApiError, or undefined when the body does not have that shape.
 */
function readEnvelope(body: unknown): ApiError | undefined {
  if (!isRecord(body) || !isRecord(body["error"])) return undefined;
  const { code, field, message, fields } = body["error"];
  if (typeof code !== "string" || typeof message !== "string") return undefined;
  const list = Array.isArray(fields) ? fields.filter(isFieldError) : [];
  return {
    code,
    message,
    ...(typeof field === "string" ? { field } : {}),
    ...(list.length > 0 ? { fields: list } : {}),
  };
}

/**
 * Tells whether a thrown value is the error of an aborted fetch.
 * @param cause - anything caught in a catch block.
 * It checks the name, not `instanceof`: the error may come from another realm
 * (Node's fetch under jsdom), where neither `DOMException` nor `Error` is the
 * same class as ours (a test of this file proved it for `Error`).
 * @returns true for an object whose name is AbortError.
 */
export function isAbortError(cause: unknown): boolean {
  return isRecord(cause) && cause["name"] === "AbortError";
}

/**
 * Parses a response body as JSON, or returns undefined when it is not JSON.
 * An abort while the body is being read is rethrown: it is the caller's choice,
 * not a bad answer from the server.
 * @param res - the fetch response.
 * @returns the parsed JSON, or undefined when the body is not JSON.
 */
async function readJSON(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch (cause) {
    if (isAbortError(cause)) throw cause;
    return undefined;
  }
}

/**
 * Makes the error for an answer that has no error envelope.
 * @param status - HTTP status of the answer.
 * @returns for 5xx, `unavailable` (this is what a proxy sends when the API is
 * down); otherwise `bad_response`.
 */
function noEnvelopeError(status: number): ApiError {
  if (status >= 500) {
    return { code: "unavailable", message: "The server is not available. Please try again in a moment." };
  }
  return { code: "bad_response", message: "unexpected error response" };
}

/**
 * Sends one request and returns a typed result. It never throws, except an
 * AbortError when `init.signal` is aborted (that is the caller's own choice).
 * The body is `unknown` until `parse` accepts it: `as T` would prove nothing,
 * because TypeScript generics are erased at runtime.
 * @param path - path after the base URL, such as `/exercises`.
 * @param init - fetch options (method, headers, body, signal).
 * @param parse - a type guard-like function; returns undefined for a wrong shape.
 * @returns `{ok:true,data}` or `{ok:false,error}`; `network`, `unavailable` and `bad_response` are made here.
 */
export async function request<T>(
  path: string,
  init: RequestInit,
  parse: (body: unknown) => T | undefined,
): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetch(API_BASE + path, init);
  } catch (cause) {
    // An aborted request is the caller's choice, so let it pass through as a throw.
    if (isAbortError(cause)) throw cause;
    return { ok: false, error: { code: "network", message: "could not reach the server" } };
  }
  const body = await readJSON(res);
  if (!res.ok) {
    const envelope = readEnvelope(body);
    return { ok: false, error: envelope ?? noEnvelopeError(res.status) };
  }
  const data = parse(body);
  if (data === undefined) {
    return { ok: false, error: { code: "bad_response", message: "unexpected response from the server" } };
  }
  return { ok: true, data };
}
