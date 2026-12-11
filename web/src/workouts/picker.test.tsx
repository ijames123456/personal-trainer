import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { ProgramPage } from "./ProgramPage";

/** Callback for the screen's buttons, which this test does not press. */
function noop() {
  return undefined;
}

/**
 * A server with one exercise, in a group the user never opened.
 * @param url - the requested list.
 * @returns the list of that group.
 */
function fakeFetch(url: string): Promise<Response> {
  const items = url.endsWith("group=legs") ? [{ id: "e_2", name: "Squat", group: "legs" }] : [];
  return Promise.resolve(new Response(JSON.stringify({ items }), { status: 200 }));
}

describe("exercise picker", () => {
  it("offers an exercise of a group that was never opened on this device", async () => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    vi.stubGlobal("fetch", fakeFetch);
    const user = userEvent.setup();
    render(<ProgramPage onBack={noop} onStart={noop} />);

    await user.click(await screen.findByRole("button", { name: "New program" }));

    expect(await screen.findByRole("option", { name: "Squat" })).toBeInTheDocument();
  });
});
