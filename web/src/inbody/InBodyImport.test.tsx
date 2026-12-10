import { render, screen } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { InBodyImport } from "./InBodyImport";
import { syntheticCsv, type SyntheticRow } from "./testData";
import { memoryStore } from "./testStore";

/**
 * @param user - the fake user.
 * @param rows - the scans in the file.
 */
async function pick(user: UserEvent, rows: readonly SyntheticRow[]): Promise<void> {
  const file = new File([syntheticCsv(rows, { "Synthetic A(kg)": rows.map(() => "1.5") })], "sample.csv", {
    type: "text/csv",
  });
  await user.upload(screen.getByLabelText("CSV file from InBody"), file);
}

/** @returns the Save button of the preview. */
function saveButton() {
  return screen.getByRole("button", { name: "Save" });
}

describe("InBodyImport", () => {
  it("previews, saves, and finds nothing new the second time", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const store = memoryStore();
    const user = userEvent.setup();
    render(<InBodyImport store={store} onBack={vi.fn()} />);
    const rows = [{}, { measuredAt: "20240301083000" }];

    await pick(user, rows);
    expect(await screen.findByText("New: 2")).toBeInTheDocument();
    expect(screen.getByText("Synthetic A(kg)")).toBeInTheDocument();
    expect(await store.readAll()).toEqual([]);
    await user.click(saveButton());
    expect(await screen.findByText("Saved: 2")).toBeInTheDocument();
    expect(await screen.findAllByText(/weight 70 kg, body fat 20 %/)).toHaveLength(2);

    await pick(user, rows);
    expect(await screen.findByText("Already saved: 2")).toBeInTheDocument();
    expect(screen.getByText("New: 0")).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("counts a changed scan", async () => {
    const user = userEvent.setup();
    render(<InBodyImport store={memoryStore()} onBack={vi.fn()} />);
    await pick(user, [{}]);
    await user.click(await screen.findByRole("button", { name: "Save" }));
    await pick(user, [{ weightKg: "71.0" }]);
    expect(await screen.findByText("Changed, will be replaced: 1")).toBeInTheDocument();
    expect(saveButton()).toBeEnabled();
  });

  it("blocks the save when two rows contradict each other", async () => {
    const user = userEvent.setup();
    render(<InBodyImport store={memoryStore()} onBack={vi.fn()} />);
    await pick(user, [{}, { weightKg: "71.0" }]);
    expect(await screen.findByText("Row 3: same time as row 2, different values")).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
  });

  it("shows where the file is wrong, without the cell or a Save button", async () => {
    const user = userEvent.setup();
    render(<InBodyImport store={memoryStore()} onBack={vi.fn()} />);
    await pick(user, [{ weightKg: "abc" }]);
    expect(await screen.findByText("Row 2, column weight: not a number")).toBeInTheDocument();
    expect(screen.queryByText(/abc/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
  });

  it("says so when saving fails", async () => {
    const store = { ...memoryStore(), saveAll: () => Promise.reject(new Error("full")) };
    const user = userEvent.setup();
    render(<InBodyImport store={store} onBack={vi.fn()} />);
    await pick(user, [{}]);
    await user.click(await screen.findByRole("button", { name: "Save" }));
    expect(await screen.findByText("Could not save. Nothing was changed.")).toBeInTheDocument();
  });

  it("cancels the preview and goes back", async () => {
    const onBack = vi.fn();
    const user = userEvent.setup();
    render(<InBodyImport store={memoryStore()} onBack={onBack} />);
    await pick(user, [{}]);
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalled();
  });
});
