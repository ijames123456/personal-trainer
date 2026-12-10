// The whole path with a real (fake) IndexedDB: jsdom has none, so without this
// the page tests would never reach the store.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { ExercisesPage } from "./ExercisesPage";

const SQUAT = { id: "e_" + "a".repeat(32), name: "Squat", group: "chest" };

/**
 * Replaces global fetch with a fake server that can be switched off.
 * @returns the switch: set `up` to false to make every request fail.
 */
function stubServer() {
  const server = { up: true };
  vi.stubGlobal("fetch", (url: string) => {
    if (!server.up) return Promise.reject(new TypeError("Failed to fetch"));
    const body = url.includes("group=") ? { items: url.includes("chest") ? [SQUAT] : [] } : SQUAT;
    return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
  });
  return server;
}

describe("offline notes", () => {
  it("marks device copies, and removes the mark once the server answers", async () => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    const server = stubServer();
    const user = userEvent.setup();
    render(<ExercisesPage />);
    expect(await screen.findByText("Squat")).toBeInTheDocument();

    server.up = false;
    await user.selectOptions(screen.getByLabelText("Show group"), "legs");
    await user.selectOptions(screen.getByLabelText("Show group"), "chest");
    expect(await screen.findByText(/Saved list from/)).toBeInTheDocument();
    await user.type(screen.getByLabelText("Exercise ID"), SQUAT.id);
    await user.click(screen.getByRole("button", { name: "Load exercise" }));
    expect(await screen.findByText(/This is the saved copy/)).toBeInTheDocument();

    server.up = true;
    await user.selectOptions(screen.getByLabelText("Show group"), "legs");
    await user.selectOptions(screen.getByLabelText("Show group"), "chest");
    await user.click(screen.getByRole("button", { name: "Load exercise" }));
    expect(await screen.findByText("Squat (chest)")).toBeInTheDocument();
    // Wait for the list too: while it loads, its note is hidden anyway.
    expect(await screen.findByRole("listitem")).toHaveTextContent("Squat");
    expect(screen.queryByText(/Saved list from/)).not.toBeInTheDocument();
    expect(screen.queryByText(/This is the saved copy/)).not.toBeInTheDocument();
  });
});
