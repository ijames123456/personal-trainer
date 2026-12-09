import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ExerciseLookup } from "./ExerciseLookup";
import { isExerciseId } from "./validate";

const GOOD_ID = "e_" + "a".repeat(32);

/**
 * Replaces global fetch with a fake that answers once with JSON.
 * @param status - HTTP status of the fake answer.
 * @param body - value sent back as JSON.
 * @returns the fake fetch, so a test can check how it was called.
 */
function stubFetch(status: number, body: unknown) {
  const fake = vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })));
  vi.stubGlobal("fetch", fake);
  return fake;
}

/**
 * Types an ID into the box and presses the button.
 * @param id - the text to type.
 */
async function lookup(id: string) {
  const user = userEvent.setup();
  render(<ExerciseLookup />);
  await user.type(screen.getByLabelText("Exercise ID"), id);
  await user.click(screen.getByRole("button", { name: "Load exercise" }));
}

describe("isExerciseId", () => {
  it("accepts e_ + 32 lower-case hex digits only", () => {
    expect(isExerciseId(GOOD_ID)).toBe(true);
    expect(isExerciseId("e_" + "A".repeat(32))).toBe(false);
    expect(isExerciseId("e_" + "a".repeat(31))).toBe(false);
    expect(isExerciseId(GOOD_ID + "\n")).toBe(false);
  });
});

describe("ExerciseLookup", () => {
  it("refuses a badly shaped ID without a request", async () => {
    const fake = stubFetch(200, {});
    await lookup("nope");
    expect(screen.getByText("That ID is not valid.")).toBeInTheDocument();
    expect(fake).not.toHaveBeenCalled();
  });

  it("shows the exercise when found", async () => {
    stubFetch(200, { id: GOOD_ID, name: "Squat", group: "legs" });
    await lookup(GOOD_ID);
    expect(await screen.findByText("Squat (legs)")).toBeInTheDocument();
  });

  it("says not found on 404", async () => {
    stubFetch(404, { error: { code: "not_found", message: "exercise not found" } });
    await lookup(GOOD_ID);
    expect(await screen.findByText("No exercise with that ID.")).toBeInTheDocument();
  });

  it("says invalid when the server answers validation", async () => {
    const fake = stubFetch(400, { error: { code: "validation", field: "id", message: "bad id" } });
    await lookup(GOOD_ID);
    expect(await screen.findByText("That ID is not valid.")).toBeInTheDocument();
    // The same text also comes from the local check, so prove the request was sent.
    expect(fake).toHaveBeenCalledOnce();
  });
});
