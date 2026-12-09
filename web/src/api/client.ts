import type { ApiError, ApiResult } from "../exercises/types";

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
 * Reads the server error envelope `{"error":{"code","field"?,"message"}}`.
 * @param body - parsed JSON of an error response.
 * @returns the ApiError, or undefined when the body does not have that shape.
 */
function readEnvelope(body: unknown): ApiError | undefined {
  if (!isRecord(body) || !isRecord(body["error"])) return undefined;
  const { code, field, message } = body["error"];
  if (typeof code !== "string" || typeof message !== "string") return undefined;
  return typeof field === "string" ? { code, field, message } : { code, message };
}

/**
 * Parses a response body as JSON, or returns undefined when it is not JSON.
 * @param res - the fetch response.
 */
async function readJSON(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return undefined;
  }
}

/**
 * Sends one request and returns a typed result. It never throws.
 * The body is `unknown` until `parse` accepts it: `as T` would prove nothing,
 * because TypeScript generics are erased at runtime.
 * @param path - path after the base URL, such as `/exercises`.
 * @param init - fetch options (method, headers, body, signal).
 * @param parse - a type guard-like function; returns undefined for a wrong shape.
 * @returns `{ok:true,data}` or `{ok:false,error}`; `network` and `bad_response` are made here.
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
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    return { ok: false, error: { code: "network", message: "could not reach the server" } };
  }
  const body = await readJSON(res);
  if (!res.ok) {
    const envelope = readEnvelope(body);
    return { ok: false, error: envelope ?? { code: "bad_response", message: "unexpected error response" } };
  }
  const data = parse(body);
  if (data === undefined) {
    return { ok: false, error: { code: "bad_response", message: "unexpected response from the server" } };
  }
  return { ok: true, data };
}
