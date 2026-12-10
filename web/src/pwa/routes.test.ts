import { describe, expect, it } from "vitest";
import { API_PATHS } from "./routes";

/**
 * Applies the deny list the way Workbox does: against path plus query.
 * @param path - pathname and search of a navigation.
 * @returns true when the app shell must not answer it.
 */
function isDenied(path: string): boolean {
  return API_PATHS.some((pattern) => pattern.test(path));
}

describe("API_PATHS", () => {
  it("denies the API", () => {
    expect(isDenied("/api")).toBe(true);
    expect(isDenied("/api?x=1")).toBe(true);
    expect(isDenied("/api/exercises?group=legs")).toBe(true);
  });

  it("lets app pages through", () => {
    expect(isDenied("/")).toBe(false);
    expect(isDenied("/apiary")).toBe(false);
  });
});
