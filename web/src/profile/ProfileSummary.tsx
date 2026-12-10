import { estimateEnergy } from "../energy/estimate";
import type { EnergyEstimate, Range } from "../energy/types";
import { useI18n } from "../i18n/context";
import type { MessageKey } from "../i18n/messages";
import { card, errorText, heading, secondaryButton } from "../ui/classes";
import { DeleteData } from "./DeleteData";
import type { SavedProfile } from "./types";

/**
 * @param value - a whole number.
 * @returns it with thousands separators.
 */
function numberText(value: number): string {
  return value.toLocaleString("en-US");
}

/**
 * @param range - whole numbers.
 * @returns text such as "2,507 (2,129–2,914)".
 */
function rangeText({ low, point, high }: Range): string {
  return `${numberText(point)} (${numberText(low)}–${numberText(high)})`;
}

/**
 * @param props - the estimate.
 * @returns the numbers and warnings.
 */
function Estimate({ estimate }: Readonly<{ estimate: EnergyEstimate }>) {
  const { t } = useI18n();
  return (
    <div>
      <dl className="flex flex-col gap-1">
        <dt className="text-sm text-muted">{t("profile.tdee")}</dt>
        <dd>{rangeText(estimate.tdeeKcal)}</dd>
        <dt className="text-sm text-muted">{t("profile.target")}</dt>
        <dd>{rangeText(estimate.targetKcal)}</dd>
        <dt className="text-sm text-muted">{t("profile.protein")}</dt>
        <dd>{rangeText(estimate.proteinG)}</dd>
      </dl>
      {estimate.warnings.map((code) => (
        <p key={code} className="mt-2 text-sm">
          {t(`warning.${code}`)}
        </p>
      ))}
      <p className="mt-2 text-sm text-muted">{t("profile.estimate")}</p>
    </div>
  );
}

interface Props {
  profile: SavedProfile;
  currentYear: number;
  note: MessageKey | undefined;
  onEdit: () => void;
  onDelete: () => void;
}

/**
 * Shows the estimate. It is computed here on every render and never stored, so
 * a formula fix reaches old profiles too.
 * @param props - see Props.
 * @returns the profile card.
 */
export function ProfileSummary({ profile, currentYear, note, onEdit, onDelete }: Readonly<Props>) {
  const { t } = useI18n();
  const result = estimateEnergy(profile.body, currentYear);
  return (
    <section className={`${card} flex flex-col gap-3`}>
      <h2 className={heading}>{t("profile.heading")}</h2>
      {note !== undefined && <output className={errorText}>{t(note)}</output>}
      {result.ok ? (
        <Estimate estimate={result.estimate} />
      ) : (
        <p>{t("profile.update", { fields: result.fields.map((field) => t(`energy.${field}`)).join(", ") })}</p>
      )}
      <button type="button" className={secondaryButton} onClick={onEdit}>
        {t("profile.edit")}
      </button>
      <DeleteData onDelete={onDelete} />
    </section>
  );
}
