import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useI18n } from "../i18n/context";
import type { Language, Translate } from "../i18n/language";
import { card, control, errorText, heading, label, primaryButton, secondaryButton } from "../ui/classes";
import { readInBodyFile } from "./file";
import { scanDateFormat } from "./format";
import { MAX_LISTED } from "./limits";
import { planImport, type ImportPlan } from "./merge";
import { RecentScans } from "./RecentScans";
import { indexedDbMeasurementStore, type MeasurementStore } from "./store";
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
  const format = scanDateFormat(language);
  return t("inbody.result", {
    count: measurements.length,
    first: format.format(Math.min(...times)),
    last: format.format(Math.max(...times)),
  });
}

type Accepted = Extract<ImportResult, { ok: true }>;
type Refused = Extract<ImportResult, { ok: false }>;

/** Where the import is. A union, so impossible mixes cannot be written. */
type State =
  | { kind: "idle" }
  | { kind: "reading" }
  | { kind: "refused"; result: Refused }
  | { kind: "preview"; result: Accepted; plan: ImportPlan }
  | { kind: "saving" }
  | { kind: "saved"; count: number }
  | { kind: "failed"; note: "inbody.cannotRead" | "inbody.cannotSave" };

/**
 * Says why a file was refused.
 * @param props - the refused result.
 * @returns one line per listed error.
 */
function Refusal({ result }: Readonly<{ result: Refused }>) {
  const { t } = useI18n();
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

/**
 * Lists the rows that stop the save.
 * @param props - the plan.
 * @returns nothing when there is no conflict.
 */
function Conflicts({ plan }: Readonly<{ plan: ImportPlan }>) {
  const { t } = useI18n();
  const hidden = plan.conflicts.length - MAX_LISTED;
  if (plan.conflicts.length === 0) return null;
  return (
    <output className={errorText}>
      {plan.conflicts.slice(0, MAX_LISTED).map(({ row, firstRow }) => (
        <span key={row} className="block">
          {t("inbody.conflict", { row, firstRow })}
        </span>
      ))}
      {hidden > 0 && <span className="block">{t("inbody.more", { count: hidden })}</span>}
    </output>
  );
}

/**
 * A contradicting row is already listed as a conflict, so its "same time"
 * warning would say it twice.
 * @param warnings - the warnings of the file.
 * @param plan - holds the conflicts.
 * @returns the warnings worth showing.
 */
function shownWarnings(warnings: readonly ImportWarning[], plan: ImportPlan): ImportWarning[] {
  const conflicting = new Set(plan.conflicts.map((conflict) => conflict.row));
  return warnings.filter((warning) => warning.code !== "duplicate_time" || !conflicting.has(warning.row));
}

/**
 * Shows what saving would do, without any measured value.
 * @param props - the file's result and the plan.
 * @returns the lines of the preview.
 */
function Preview({ result, plan }: Readonly<{ result: Accepted; plan: ImportPlan }>) {
  const { t, language } = useI18n();
  const warnings = shownWarnings(result.warnings, plan);
  const hidden = warnings.length - MAX_LISTED;
  const hiddenChanged = plan.changed.length - MAX_LISTED;
  const format = scanDateFormat(language, true);
  return (
    <div className="mt-3 text-sm">
      <output className="block">
        <span className="block">{summaryLine(result.measurements, language, t)}</span>
        <span className="block">{t("inbody.added", { count: plan.added })}</span>
        <span className="block">{t("inbody.unchanged", { count: plan.unchanged })}</span>
        <span className="block">{t("inbody.changed", { count: plan.changed.length })}</span>
      </output>
      {plan.changed.length > 0 && (
        <ul className="text-muted">
          {plan.changed.slice(0, MAX_LISTED).map((time) => (
            <li key={time}>{format.format(time)}</li>
          ))}
          {hiddenChanged > 0 && <li>{t("inbody.more", { count: hiddenChanged })}</li>}
        </ul>
      )}
      <p className="text-muted">{t("inbody.skipped", { count: result.skippedColumns })}</p>
      <details>
        <summary>{t("inbody.kept", { count: result.keptColumns.length })}</summary>
        <ul className="text-muted">
          {result.keptColumns.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      </details>
      {warnings.slice(0, MAX_LISTED).map((warning) => (
        <p key={`${String(warning.row)}-${warning.code}`}>{warningLine(warning, t)}</p>
      ))}
      {hidden > 0 && <p>{t("inbody.more", { count: hidden })}</p>}
      <Conflicts plan={plan} />
      {plan.toSave.length === 0 && plan.conflicts.length === 0 && <p>{t("inbody.nothingNew")}</p>}
    </div>
  );
}

interface Props {
  onBack: () => void;
  /** Replaced in tests. */
  store?: MeasurementStore;
}

/**
 * Imports an InBody export: pick, look at the preview, then save.
 * @param props - see Props.
 * @returns the import screen.
 */
export function InBodyImport(props: Readonly<Props>) {
  const { t } = useI18n();
  const [store] = useState(() => props.store ?? indexedDbMeasurementStore(indexedDB));
  // The state holds codes, not text, so switching language rewords it.
  const [state, setState] = useState<State>({ kind: "idle" });
  // Raised after a save, which remounts the list of saved scans.
  const [revision, setRevision] = useState(0);
  // Counts picks, so a slow earlier file cannot replace a later one.
  const latest = useRef(0);
  const title = useRef<HTMLHeadingElement>(null);

  // A new screen: move the focus, or a screen reader stays on the old button.
  useEffect(() => {
    title.current?.focus();
  }, []);

  /**
   * Reads the file and compares it with the device. Nothing is written.
   * @param file - the picked file.
   * @returns the next state.
   */
  async function examine(file: File): Promise<State> {
    const result = await readInBodyFile(file, Date.now());
    if (!result.ok) return { kind: "refused", result };
    try {
      return { kind: "preview", result, plan: planImport(result.measurements, await store.readAll()) };
    } catch {
      return { kind: "failed", note: "inbody.cannotRead" };
    }
  }

  /**
   * Reads the picked file and shows the preview.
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
    setState({ kind: "reading" });
    const next = await examine(file);
    if (pick === latest.current) setState(next);
  }

  /**
   * Writes the planned scans.
   * @param plan - what the preview showed.
   */
  function handleSave(plan: ImportPlan) {
    setState({ kind: "saving" });
    store.saveAll(plan.toSave).then(
      () => {
        setState({ kind: "saved", count: plan.toSave.length });
        setRevision((current) => current + 1);
      },
      () => {
        setState({ kind: "failed", note: "inbody.cannotSave" });
      },
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-3 px-4 pt-4">
      <button type="button" className={secondaryButton} onClick={props.onBack}>
        {t("nav.back")}
      </button>
      <section className={card}>
        <h2 className={heading} ref={title} tabIndex={-1}>
          {t("inbody.heading")}
        </h2>
        <label className={label} htmlFor="inbody-file">
          {t("inbody.pick")}
        </label>
        <input
          id="inbody-file"
          type="file"
          accept=".csv,text/csv"
          className={`${control} py-2`}
          disabled={state.kind === "saving"}
          onChange={(event) => void handleChange(event)}
        />
        <p className="mt-2 text-sm text-muted">{t("inbody.privacy")}</p>
        {state.kind === "refused" && <Refusal result={state.result} />}
        {state.kind === "preview" && (
          <>
            <Preview result={state.result} plan={state.plan} />
            <div className="mt-3 flex flex-col gap-2">
              <button
                type="button"
                className={primaryButton}
                disabled={state.plan.toSave.length === 0 || state.plan.conflicts.length > 0}
                onClick={() => {
                  handleSave(state.plan);
                }}
              >
                {t("inbody.save")}
              </button>
              <button
                type="button"
                className={secondaryButton}
                onClick={() => {
                  setState({ kind: "idle" });
                }}
              >
                {t("inbody.cancel")}
              </button>
            </div>
          </>
        )}
        {state.kind === "saved" && (
          <output className="mt-3 block text-sm">{t("inbody.saved", { count: state.count })}</output>
        )}
        {state.kind === "failed" && <output className={errorText}>{t(state.note)}</output>}
        <RecentScans key={revision} store={store} />
      </section>
    </div>
  );
}
