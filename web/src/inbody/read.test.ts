import { parseCell, parseMeasuredAt } from "./cells";
import { COLUMNS } from "./columns";
import { parseCsv, stripBom } from "./csv";
import { readInBodyFile } from "./file";
import { mapHeaders, normalizeHeader } from "./headers";
import { MAX_BYTES } from "./limits";
import { readInBodyText } from "./read";
import { GOOD_ROW, syntheticCsv } from "./testData";

const NOW = Date.UTC(2025, 0, 1);
const HEADERS = COLUMNS.map((column) => column.header);

describe("parseCsv", () => {
  it("strips only a leading BOM", () => {
    expect(stripBom("\uFEFFa\uFEFF")).toBe("a\uFEFF");
  });

  it("handles quotes, CRLF and a missing last line break", () => {
    expect(parseCsv('a,"b,""c""\nd"\r\ne,')).toEqual({
      ok: true,
      records: [["a", 'b,"c"\nd'], ["e", ""]],
    });
  });

  it("adds no empty record after the last line break", () => {
    expect(parseCsv("a\n")).toEqual({ ok: true, records: [["a"]] });
    expect(parseCsv("")).toEqual({ ok: true, records: [] });
  });

  it("reports the row of an unterminated quote", () => {
    expect(parseCsv('a\n"b')).toEqual({ ok: false, code: "unterminated_quote", row: 2 });
  });
});

describe("cells", () => {
  it("reads numbers and the empty marks", () => {
    expect(parseCell(" 70.5 ")).toEqual({ kind: "ok", value: 70.5 });
    expect(parseCell("-3.2")).toEqual({ kind: "ok", value: -3.2 });
    expect(parseCell("-")).toEqual({ kind: "null" });
    expect(parseCell("")).toEqual({ kind: "null" });
  });

  it.each(["1e2", "70,5", "NaN", "Infinity", "0x10"])("refuses %s", (text) => {
    expect(parseCell(text)).toEqual({ kind: "invalid" });
  });

  it("reads the time as Bangkok time", () => {
    expect(parseMeasuredAt("20240101000000", NOW)).toEqual({ ok: true, ms: Date.UTC(2023, 11, 31, 17) });
  });

  it.each([
    ["20240230000000", "bad_date"],
    ["2024011508300", "bad_date"],
    ["19990101000000", "bad_date"],
    ["25670115083000", "buddhist_year"],
    ["20250103000000", "future_date"],
  ])("refuses the time %s", (text, code) => {
    expect(parseMeasuredAt(text, NOW)).toEqual({ ok: false, code });
  });
});

describe("headers", () => {
  it("finds columns in any order and lists the others", () => {
    const result = mapHeaders(["other", ...[...HEADERS].reverse()]);
    expect(result.ok && result.extra).toEqual([{ name: "other", index: 0 }]);
    expect(result.ok && result.positions.get("measuredAt")).toBe(HEADERS.length);
  });

  it("treats both encodings of sara am as one", () => {
    expect(normalizeHeader(" น้ำ ")).toBe(normalizeHeader("น้ํา"));
  });

  it("reports missing columns and each duplicate once", () => {
    const result = mapHeaders([HEADERS[0] ?? "", HEADERS[0] ?? "", HEADERS[0] ?? ""]);
    expect(result).toEqual({
      ok: false,
      errors: [
        { code: "duplicate_column", row: 1, column: "measuredAt" },
        { code: "missing_column", row: 1, column: "weightKg" },
      ],
    });
  });
});

describe("readInBodyText", () => {
  it("reads a file with a BOM", () => {
    const result = readInBodyText(`\uFEFF${syntheticCsv([{ bmi: "-" }])}`, NOW);
    expect(result).toMatchObject({ ok: true, skippedColumns: 0, warnings: [] });
    expect(result.ok && result.measurements[0]?.values).toMatchObject({ weightKg: 70, bmi: null });
  });

  it("reads a quoted first header after a BOM", () => {
    // header.trim() would hide a leftover BOM, but not a quote that no longer
    // starts the field.
    const quoted = syntheticCsv([{}]).replace(HEADERS[0] ?? "", `"${HEADERS[0] ?? ""}"`);
    expect(readInBodyText(`\uFEFF${quoted}`, NOW)).toMatchObject({ ok: true });
  });

  it("refuses a file without data or with too many rows", () => {
    expect(readInBodyText(HEADERS.join(","), NOW)).toMatchObject({ errors: [{ code: "empty_file" }] });
    const many = syntheticCsv(Array.from({ length: 2001 }, () => GOOD_ROW));
    expect(readInBodyText(many, NOW)).toMatchObject({ errors: [{ code: "too_many_rows" }] });
  });

  it("ignores blank lines at the end but not between rows", () => {
    expect(readInBodyText(`${syntheticCsv([{}])}\r\n\r\n`, NOW)).toMatchObject({ ok: true });
    const gap = syntheticCsv([{}, {}]).replace("\r\n2024", "\r\n\r\n2024");
    expect(readInBodyText(gap, NOW)).toMatchObject({ errors: [{ code: "ragged_row", row: 2 }] });
  });

  it("refuses a ragged row", () => {
    const text = `${syntheticCsv([{}])}1,2\n`;
    expect(readInBodyText(text, NOW)).toMatchObject({ errors: [{ code: "ragged_row", row: 3 }] });
  });

  it("reports position and code of each bad cell, never its text", () => {
    const result = readInBodyText(
      syntheticCsv([{ weightKg: "-" }, { weightKg: "987.654", bmi: "secret" }, { measuredAt: "20991231235959" }]),
      NOW,
    );
    // toEqual also fails on an extra property that could carry the cell text.
    expect(result).toEqual({
      ok: false,
      total: 4,
      errors: [
        { code: "missing_value", row: 2, column: "weightKg" },
        { code: "out_of_range", row: 3, column: "weightKg" },
        { code: "bad_number", row: 3, column: "bmi" },
        { code: "future_date", row: 4, column: "measuredAt" },
      ],
    });
  });

  it("caps the listed errors and keeps the total", () => {
    const result = readInBodyText(syntheticCsv(Array.from({ length: 25 }, () => ({ weightKg: "x" }))), NOW);
    expect(!result.ok && [result.errors.length, result.total]).toEqual([20, 25]);
  });

  it("warns about disagreeing lean mass and repeated times", () => {
    const result = readInBodyText(syntheticCsv([{}, { bmrKcal: "1700" }]), NOW);
    expect(result.ok && result.warnings).toEqual([
      { code: "lean_mass_mismatch", row: 3 },
      { code: "duplicate_time", row: 3, firstRow: 2 },
    ]);
  });
});

describe("extra columns", () => {
  /**
   * @param extra - invented columns.
   * @returns the accepted result for one row.
   */
  function readWith(extra: Record<string, string[]>) {
    const result = readInBodyText(syntheticCsv([{}], extra), NOW);
    if (!result.ok) throw new Error("expected an accepted file");
    return result;
  }

  it("keeps number columns under the normalised header", () => {
    const result = readWith({ "  Synthetic   A ": ["1.5"], "Synthetic B": ["-"] });
    expect(result.measurements[0]?.extra).toEqual({ "Synthetic A": 1.5, "Synthetic B": null });
    expect(result.keptColumns).toEqual(["Synthetic A", "Synthetic B"]);
  });

  it("drops a whole column when one cell is not a finite number", () => {
    const rows = [{}, { measuredAt: "20240301083000" }];
    const result = readInBodyText(syntheticCsv(rows, { Text: ["1", "x"], Huge: ["9".repeat(400), "1"] }), NOW);
    expect(result.ok && [result.keptColumns, result.skippedColumns]).toEqual([[], 2]);
    expect(result.ok && result.measurements[0]?.extra).toEqual({});
  });

  it("skips blank, long and over-cap headers", () => {
    const many = Object.fromEntries(Array.from({ length: 101 }, (_, index) => [`C${String(index)}`, ["1"]]));
    const result = readWith({ " ": ["1"], ["L".repeat(101)]: ["1"], ...many });
    expect([result.keptColumns.length, result.skippedColumns]).toEqual([100, 3]);
  });

  it("skips every copy of a repeated header", () => {
    const result = readWith({ Same: ["1"], "Same ": ["2"] });
    expect([result.keptColumns, result.skippedColumns]).toEqual([[], 2]);
  });

  it("keeps a header named __proto__ as a plain property", () => {
    const result = readWith(Object.fromEntries([["__proto__", ["1"]]]));
    expect(Object.entries(result.measurements[0]?.extra ?? {})).toEqual([["__proto__", 1]]);
  });
});

describe("readInBodyFile", () => {
  it("refuses a large file without reading it", async () => {
    const file = new File([new Uint8Array(MAX_BYTES + 1)], "big.csv");
    const read = vi.fn();
    Object.defineProperty(file, "arrayBuffer", { value: read });
    expect(await readInBodyFile(file, NOW)).toMatchObject({ errors: [{ code: "too_large" }] });
    expect(read).not.toHaveBeenCalled();
  });

  it("refuses bytes that are not UTF-8", async () => {
    const file = new File([new Uint8Array([0xff, 0xfe, 0x41])], "wrong.csv");
    expect(await readInBodyFile(file, NOW)).toMatchObject({ errors: [{ code: "not_utf8" }] });
  });
});
