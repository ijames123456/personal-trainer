import { describe, expect, it, vi } from "vitest";
import { createExercise, listExercises } from "../exercises/api";

/**
 * Replaces global fetch with a fake that answers once.
 * @param status - HTTP status of the fake answer.
 * @param body - value sent back as JSON text (a string is sent as is).
 * @returns the fake fetch, so a test can check how it was called.
 */
function stubFetch(status: number, body: unknown) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  const fake = vi.fn(() => Promise.resolve(new Response(text, { status })));
  vi.stubGlobal("fetch", fake);
  return fake;
}

describe("api client", () => {
  it("returns data for a good list", async () => {
    stubFetch(200, { items: [{ id: "e_1", name: "Squat", group: "legs" }] });
    const result = await listExercises("legs");
    expect(result).toEqual({ ok: true, data: [{ id: "e_1", name: "Squat", group: "legs" }] });
  });

  it("sends the group in the query string", async () => {
    const fake = stubFetch(200, { items: [] });
    await listExercises("legs");
    expect(fake).toHaveBeenCalledWith("/api/exercises?group=legs", {});
  });

  it("maps the server error envelope, keeping the field", async () => {
    stubFetch(400, { error: { code: "validation", field: "name", message: "must not be blank" } });
    const result = await createExercise({ name: "", group: "legs" });
    expect(result).toEqual({ ok: false, error: { code: "validation", field: "name", message: "must not be blank" } });
  });

  it("does not trust a body of the wrong shape", async () => {
    stubFetch(200, { items: [{ id: 1, name: "Squat", group: "legs" }] });
    const result = await listExercises("legs");
    expect(result).toMatchObject({ ok: false, error: { code: "bad_response" } });
  });

  it("treats a non-JSON error body as bad_response", async () => {
    stubFetch(502, "<html>bad gateway</html>");
    const result = await listExercises("legs");
    expect(result).toMatchObject({ ok: false, error: { code: "bad_response" } });
  });

  it("says the server is not available for a 5xx without a body", async () => {
    stubFetch(502, "");
    const result = await listExercises("legs");
    expect(result).toMatchObject({ ok: false, error: { message: "The server is not available. Please try again in a moment." } });
  });

  it("keeps the general message for another status without an envelope", async () => {
    stubFetch(404, "");
    const result = await listExercises("legs");
    expect(result).toMatchObject({ ok: false, error: { message: "unexpected error response" } });
  });

  it("rethrows an abort that lands while the body is read", async () => {
    const abort = new DOMException("aborted", "AbortError");
    const res = new Response("{}", { status: 200 });
    vi.spyOn(res, "json").mockRejectedValue(abort);
    vi.stubGlobal("fetch", () => Promise.resolve(res));
    await expect(listExercises("legs")).rejects.toBe(abort);
  });

  it("maps a fetch failure to network", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    const result = await listExercises("legs");
    expect(result).toMatchObject({ ok: false, error: { code: "network" } });
  });
});
