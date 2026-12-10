import { estimateEnergy } from "../energy/estimate";
import type { EnergyEstimate, EnergyField, Range, WarningCode } from "../energy/types";
import { card, heading, secondaryButton } from "../ui/classes";
import { DeleteData } from "./DeleteData";
import type { SavedProfile } from "./types";

/** A Record, so a new warning code does not compile until it has wording. */
const WARNING_TEXT: Readonly<Record<WarningCode, string>> = {
  bmi_below_18_5: "Your BMI is below 18.5, so no calorie deficit is applied.",
  floor_applied: "The target was raised to a safety floor.",
  loss_rate_above_1pct_week: "This is faster than losing 1% of body weight a week.",
  target_below_general_minimum: "The target is below the usual general minimum. Consider asking a professional.",
  protein_based_on_total_weight: "Protein is based on total weight and may be higher than you need.",
};
const FIELD_TEXT: Readonly<Record<EnergyField, string>> = {
  weight_kg: "weight",
  height_cm: "height",
  birth_year: "birth year",
  body_fat_percent: "body fat",
};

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
  return (
    <div>
      <dl className="flex flex-col gap-1">
        <dt className="text-sm text-muted">TDEE (kcal per day)</dt>
        <dd>{rangeText(estimate.tdeeKcal)}</dd>
        <dt className="text-sm text-muted">Calorie target (kcal per day)</dt>
        <dd>{rangeText(estimate.targetKcal)}</dd>
        <dt className="text-sm text-muted">Protein (g per day)</dt>
        <dd>{rangeText(estimate.proteinG)}</dd>
      </dl>
      {estimate.warnings.map((code) => (
        <p key={code} className="mt-2 text-sm">
          {WARNING_TEXT[code]}
        </p>
      ))}
      <p className="mt-2 text-sm text-muted">Estimates, not medical advice.</p>
    </div>
  );
}

interface Props {
  profile: SavedProfile;
  currentYear: number;
  note: string | undefined;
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
  const result = estimateEnergy(profile.body, currentYear);
  return (
    <section className={`${card} flex flex-col gap-3`}>
      <h2 className={heading}>Your profile</h2>
      {note !== undefined && <output className="block text-sm text-danger">{note}</output>}
      {result.ok ? (
        <Estimate estimate={result.estimate} />
      ) : (
        <p>Please update: {result.fields.map((field) => FIELD_TEXT[field]).join(", ")}.</p>
      )}
      <button type="button" className={secondaryButton} onClick={onEdit}>
        Edit
      </button>
      <DeleteData onDelete={onDelete} />
    </section>
  );
}
