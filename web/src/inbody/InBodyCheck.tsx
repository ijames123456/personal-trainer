import { useRef, useState, type ChangeEvent } from "react";
import { useI18n } from "../i18n/context";
import { dateLocale, type Language, type Translate } from "../i18n/language";
import { card, control, errorText, heading, label } from "../ui/classes";
import { readInBodyFile } from "./file";
import { MAX_LISTED } from "./limits";
import type { ImportError, ImportResult, ImportWarning, Measurement } from "./types";

/**
 * Puts the position in front of an error message.
 * @param error - code and position.
 * @param t - the translate function.
 * @returns one line of text.
 */
function errorLine({ code, row, column }: ImportError, t: Translate): string {
  const message = t(`inbody.error.${code}`);
  if (row === undefined) return message;
  if (column === undefined) return t("inbody.atRow", { row, message });
  return t("inbody.atColumn", { row, column: t(`inbody.column.${column}`), message });
}

/**
 * Words one warning.
 * @param warning - code and rows.
 * @param t - the translate function.
 * @returns one line of text.
 */
function warningLine(warning: ImportWarning, t: Translate): string {
  const message =
    warning.code === "duplicate_time"
      ? t("inbody.warning.duplicate_time", { firstRow: warning.firstRow })
      : t("inbody.warning.lean_mass_mismatch");
  return t("inbody.atRow", { row: warning.row, message });
}

/**
 * Describes the span of the scans, without any measured value.
 * @param measurements - at least one scan.
 * @param language - decides the date format and calendar.
 * @param t - the translate function.
 * @returns one line of text.
 */
function summaryLine(measurements: readonly Measurement[], language: Language, t: Translate): string {
  const times = measurements.map((measurement) => measurement.measuredAt);
  const format = new Intl.DateTimeFormat(dateLocale(language), { dateStyle: "medium", timeZone: "Asia/Bangkok" });
  return t("inbody.result", {
    count: measurements.length,
    first: format.format(Math.min(...times)),
    last: format.format(Math.max(...times)),
  });
}

/**
 * Shows what the file contained, or why it was refused.
 * @param props - result of the last picked file.
 * @returns the lines of the report.
 */
function Report({ result }: Readonly<{ result: ImportResult }>) {
  const { t, language } = useI18n();
  if (!result.ok) {
    const hidden = result.total - result.errors.length;
    return (
      <output className={errorText}>
        {result.errors.map((error) => (
          <span key={`${String(error.row)}-${error.column ?? ""}-${error.code}`} className="block">
            {errorLine(error, t)}
          </span>
        ))}
        {hidden > 0 && <span className="block">{t("inbody.more", { count: hidden })}</span>}
      </output>
    );
  }
  const hidden = result.warnings.length - MAX_LISTED;
  return (
    <output className="mt-3 block text-sm">
      <span className="block">{summaryLine(result.measurements, language, t)}</span>
      <span className="block text-muted">{t("inbody.skipped", { count: result.skippedColumns })}</span>
      {result.warnings.slice(0, MAX_LISTED).map((warning) => (
        <span key={`${String(warning.row)}-${warning.code}`} className="block">
          {warningLine(warning, t)}
        </span>
      ))}
      {hidden > 0 && <span className="block">{t("inbody.more", { count: hidden })}</span>}
    </output>
  );
}

/**
 * Lets the user check that an InBody export can be read. Saving comes in lesson 10.
 * @returns a card with a file input and the report.
 */
export function InBodyCheck() {
  const { t } = useI18n();
  // The result holds codes, not text, so switching language rewords it.
  const [result, setResult] = useState<ImportResult>();
  // Counts picks, so a slow earlier file cannot replace a later one.
  const latest = useRef(0);

  /**
   * Reads the picked file and shows the report.
   * @param event - change of the file input.
   */
  async function handleChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Reset, so picking the same file again after fixing it fires change.
    input.value = "";
    if (!file) return;
    latest.current += 1;
    const pick = latest.current;
    setResult(undefined);
    const next = await readInBodyFile(file, Date.now());
    if (pick === latest.current) setResult(next);
  }

  return (
    <div className="mx-auto max-w-md px-4 pt-4">
      <section className={card}>
        <h2 className={heading}>{t("inbody.heading")}</h2>
        <label className={label} htmlFor="inbody-file">
          {t("inbody.pick")}
        </label>
        <input
          id="inbody-file"
          type="file"
          accept=".csv,text/csv"
          className={`${control} py-2`}
          onChange={(event) => void handleChange(event)}
        />
        <p className="mt-2 text-sm text-muted">{t("inbody.privacy")}</p>
        {result && <Report result={result} />}
      </section>
    </div>
  );
}
