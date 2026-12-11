// IDs are made on the device, because a workout starts without a network.

/**
 * `crypto.randomUUID` exists only in secure contexts (not on plain-http LAN
 * addresses); `getRandomValues` works everywhere.
 * @param prefix - `e`, `w`, `p` or `k`, so an ID says what it names.
 * @returns the prefix, "_" and 32 lower-case hex digits (128 random bits).
 */
export function newId(prefix: "e" | "w" | "p" | "k"): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return `${prefix}_${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}
