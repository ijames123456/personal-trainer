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
