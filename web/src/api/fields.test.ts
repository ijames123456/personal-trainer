import { describe, expect, it, vi } from "vitest";
import { noBody } from "../auth/api";
import { request } from "./client";

describe("request with several broken fields", () => {
  it("keeps every well-formed entry of fields", async () => {
    const fields = [{ field: "weight_kg", message: "m1" }, { field: 5 }, { field: "goal", message: "m2" }];
    const body = { error: { code: "validation", field: "weight_kg", message: "m1", fields } };
    vi.stubGlobal("fetch", () => Promise.resolve(new Response(JSON.stringify(body), { status: 400 })));

    const result = await request("/me/profile", {}, noBody);

    expect(result.ok).toBe(false);
    expect(result.ok ? [] : (result.error.fields ?? []).map((item) => item.field)).toEqual(["weight_kg", "goal"]);
  });
});
