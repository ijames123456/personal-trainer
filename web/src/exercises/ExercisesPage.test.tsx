import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ExercisesPage } from "./ExercisesPage";

/** One request that a test answers by hand, when it chooses. */
interface Pending {
  url: string;
  answer: (status: number, body: unknown) => void;
}

/**
 * Replaces global fetch with a fake that keeps every request open until the
 * test answers it. The fake ignores the abort signal on purpose, so the page
 * itself must drop an answer that arrives late for an old group.
 * @returns the list of requests, in the order they were made.
 */
function stubDeferredFetch(): Pending[] {
  const pending: Pending[] = [];
  vi.stubGlobal("fetch", (url: string) => {
    return new Promise<Response>((resolve) => {
      pending.push({
        url,
        answer: (status, body) => {
          resolve(new Response(JSON.stringify(body), { status }));
        },
      });
    });
  });
  return pending;
}

describe("ExercisesPage", () => {
  it("shows the list for the group that was chosen last, even if answers arrive out of order", async () => {
    const pending = stubDeferredFetch();
    const user = userEvent.setup();
    render(<ExercisesPage />);
    await waitFor(() => {
      expect(pending).toHaveLength(1);
    });
    expect(pending[0]?.url).toContain("group=chest");

    await user.selectOptions(screen.getByLabelText("Show group"), "legs");
    await waitFor(() => {
      expect(pending).toHaveLength(2);
    });
    expect(pending[1]?.url).toContain("group=legs");

    pending[1]?.answer(200, { items: [{ id: "e_2", name: "Squat", group: "legs" }] });
    expect(await screen.findByText("Squat")).toBeInTheDocument();

    // The old chest answer (an error) arrives last and must change nothing.
    pending[0]?.answer(500, { error: { code: "internal", message: "internal error" } });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByText("Squat")).toBeInTheDocument();
    expect(screen.queryByText("internal error")).not.toBeInTheDocument();
  });

  it("hides the old group's list while the new group is loading", async () => {
    const pending = stubDeferredFetch();
    const user = userEvent.setup();
    render(<ExercisesPage />);
    await waitFor(() => {
      expect(pending).toHaveLength(1);
    });
    pending[0]?.answer(200, { items: [{ id: "e_1", name: "Bench press", group: "chest" }] });
    expect(await screen.findByText("Bench press")).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Show group"), "legs");

    expect(screen.queryByText("Bench press")).not.toBeInTheDocument();
  });
});
