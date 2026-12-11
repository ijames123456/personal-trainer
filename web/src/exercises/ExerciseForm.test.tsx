import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ExerciseForm } from "./ExerciseForm";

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

describe("ExerciseForm", () => {
  it("shows client errors and sends nothing", async () => {
    const fake = stubFetch(201, {});
    const user = userEvent.setup();
    render(<ExerciseForm onCreated={() => undefined} />);

    await user.click(screen.getByRole("button", { name: "Add exercise" }));

    expect(screen.getAllByText(/must/)).toHaveLength(2);
    expect(fake).not.toHaveBeenCalled();
  });

  it("calls onCreated with the server answer and clears the name", async () => {
    stubFetch(201, { id: "e_1", name: "Squat", group: "legs" });
    const onCreated = vi.fn();
    const user = userEvent.setup();
    render(<ExerciseForm onCreated={onCreated} />);

    await user.type(screen.getByLabelText("Name"), "Squat");
    await user.selectOptions(screen.getByLabelText("Group"), "legs");
    await user.click(screen.getByRole("button", { name: "Add exercise" }));

    await waitFor(() => {
      expect(onCreated).toHaveBeenCalledWith({ id: "e_1", name: "Squat", group: "legs" });
    });
    expect(screen.getByLabelText("Name")).toHaveValue("");
  });

  it("puts a server validation error under its field", async () => {
    stubFetch(400, { error: { code: "validation", field: "name", message: "server says no" } });
    const user = userEvent.setup();
    render(<ExerciseForm onCreated={() => undefined} />);

    await user.type(screen.getByLabelText("Name"), "Squat");
    await user.selectOptions(screen.getByLabelText("Group"), "legs");
    await user.click(screen.getByRole("button", { name: "Add exercise" }));

    expect(await screen.findByText("the server did not accept this name")).toHaveAttribute("id", "exercise-name-error");
  });

  it("shows a form-level message when the network fails", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    const user = userEvent.setup();
    render(<ExerciseForm onCreated={() => undefined} />);

    await user.type(screen.getByLabelText("Name"), "Squat");
    await user.selectOptions(screen.getByLabelText("Group"), "legs");
    await user.click(screen.getByRole("button", { name: "Add exercise" }));

    expect(await screen.findByText("could not reach the server")).toBeInTheDocument();
  });
});

/**
 * @param fake - the stubbed fetch.
 * @returns the ID of every request body, in order.
 */
function sentIds(fake: { mock: { calls: unknown[][] } }): string[] {
  return fake.mock.calls.map((call) => {
    const init = call[1] as RequestInit;
    return (JSON.parse(init.body as string) as { id: string }).id;
  });
}

describe("ExerciseForm ID", () => {
  it("keeps one ID for one content, so a retry creates nothing new", async () => {
    const fake = vi.fn<typeof fetch>(() => Promise.reject(new TypeError("Failed to fetch")));
    vi.stubGlobal("fetch", fake);
    const user = userEvent.setup();
    render(<ExerciseForm onCreated={() => undefined} />);
    const submit = screen.getByRole("button", { name: "Add exercise" });

    await user.type(screen.getByLabelText("Name"), "Squat");
    await user.selectOptions(screen.getByLabelText("Group"), "legs");
    await user.click(submit);
    await user.click(submit);
    await user.type(screen.getByLabelText("Name"), "s");
    await user.click(submit);

    const [first, retry, changed] = sentIds(fake);
    expect(first).toMatch(/^e_[0-9a-f]{32}$/);
    expect(retry).toBe(first);
    expect(changed).not.toBe(first);
  });

  it("takes a new ID after a conflict, and does not talk about usernames", async () => {
    const fake = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response('{"error":{"code":"conflict","message":"taken"}}', { status: 409 })),
    );
    vi.stubGlobal("fetch", fake);
    const user = userEvent.setup();
    render(<ExerciseForm onCreated={() => undefined} />);
    const submit = screen.getByRole("button", { name: "Add exercise" });

    await user.type(screen.getByLabelText("Name"), "Squat");
    await user.selectOptions(screen.getByLabelText("Group"), "legs");
    await user.click(submit);
    expect(await screen.findByText("Could not add the exercise. Try again.")).toBeInTheDocument();
    await user.click(submit);

    const [first, second] = sentIds(fake);
    expect(second).not.toBe(first);
  });
});
