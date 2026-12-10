import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InBodyCheck } from "./InBodyCheck";
import { syntheticCsv, type SyntheticRow } from "./testData";

/**
 * Renders the card and picks a synthetic file.
 * @param rows - the scans in the file.
 */
async function pick(rows: readonly SyntheticRow[]): Promise<void> {
  render(<InBodyCheck />);
  const file = new File([syntheticCsv(rows)], "sample.csv", { type: "text/csv" });
  await userEvent.upload(screen.getByLabelText("CSV file from InBody"), file);
}

describe("InBodyCheck", () => {
  it("shows the count and dates without sending anything", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    await pick([{}, { measuredAt: "20240301083000" }]);
    expect(await screen.findByText("2 measurements, 15 Jan 2024 to 1 Mar 2024")).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("shows where the file is wrong", async () => {
    await pick([{ weightKg: "abc" }]);
    expect(await screen.findByText("Row 2, column weight: not a number")).toBeInTheDocument();
    expect(screen.queryByText(/abc/)).not.toBeInTheDocument();
  });
});
