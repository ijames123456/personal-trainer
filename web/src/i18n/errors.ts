import type { ApiError } from "../exercises/types";
import type { MessageKey } from "./messages";

// The API sends fixed English text. The UI translates the stable `code`
// instead, so the server needs to know nothing about languages.
const ERROR_KEYS: ReadonlyMap<string, MessageKey> = new Map<string, MessageKey>([
  ["network", "error.network"],
  ["unavailable", "error.unavailable"],
  ["bad_response", "error.badResponse"],
  // These two mean a bug in this app, not bad input from the user.
  ["invalid_json", "error.unknown"],
  ["unsupported_media_type", "error.unknown"],
  ["validation", "error.validation"],
  ["not_found", "error.notFound"],
  ["too_large", "error.tooLarge"],
  ["internal", "error.internal"],
  ["bad_credentials", "error.badCredentials"],
  ["wrong_password", "error.wrongPassword"],
  ["unauthorized", "error.unauthorized"],
  ["conflict", "error.usernameTaken"],
  ["rate_limited", "error.rateLimited"],
  ["signup_closed", "error.signupClosed"],
  ["forbidden", "error.unknown"],
]);

/**
 * Chooses the text for an API error.
 * @param error - an error from the server or made by the client.
 * @returns the message key; `error.unknown` for a code the UI does not know.
 */
export function errorKey(error: ApiError): MessageKey {
  return ERROR_KEYS.get(error.code) ?? "error.unknown";
}
