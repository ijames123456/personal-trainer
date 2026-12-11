import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AppHeader } from "../AppHeader";
import { OpenAccountContext } from "../ui/openAccount";
import { ExerciseForm } from "./ExerciseForm";

describe("adding an exercise without a session", () => {
  it("says an account is needed and offers to open it", async () => {
    const body = { error: { code: "unauthorized", message: "sign in first" } };
    vi.stubGlobal("fetch", () => Promise.resolve(new Response(JSON.stringify(body), { status: 401 })));
    const open = vi.fn();
    const user = userEvent.setup();
    render(
      <OpenAccountContext value={open}>
        <ExerciseForm onCreated={vi.fn()} />
      </OpenAccountContext>,
    );

    await user.type(screen.getByLabelText("Name"), "Squat");
    await user.selectOptions(screen.getByLabelText("Group"), "legs");
    await user.click(screen.getByRole("button", { name: "Add exercise" }));

    expect(await screen.findByText("Sign in or create an account to add exercises.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open account" }));
    expect(open).toHaveBeenCalledOnce();
  });

  it("opens the header panel and focuses it when asked", () => {
    const { rerender } = render(<AppHeader openRequest={0}>account card</AppHeader>);
    expect(screen.queryByText("account card")).not.toBeInTheDocument();

    rerender(<AppHeader openRequest={1}>account card</AppHeader>);

    expect(screen.getByText("account card")).toHaveFocus();
  });
});
