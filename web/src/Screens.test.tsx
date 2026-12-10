import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { IDBFactory } from "fake-indexeddb";
import { Screens } from "./Screens";

describe("Screens", () => {
  it("opens the import screen and returns with the focus on its button", async () => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    const user = userEvent.setup();
    render(<Screens />);

    await user.click(screen.getByRole("button", { name: "Import InBody" }));
    expect(screen.getByRole("heading", { name: "Import an InBody file" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Back" }));

    expect(screen.getByRole("button", { name: "Import InBody" })).toHaveFocus();
  });
});
