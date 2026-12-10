import { ACTIVITY_LEVELS, GOALS, SEXES, isActivityLevel, isGoal, isSex } from "../energy/types";
import { useI18n } from "../i18n/context";
import { NumberField, SelectField } from "./fields";
import type { DraftValues, FieldErrors, TextChange } from "./types";

interface Props {
  values: DraftValues;
  errors: FieldErrors;
  onEdit: (change: TextChange) => void;
}

/**
 * Page 1: what the energy formula needs.
 * @param props - see Props.
 * @returns the fields and the privacy note.
 */
export function BodyPage({ values, errors, onEdit }: Readonly<Props>) {
  const { t } = useI18n();
  return (
    <>
      <p className="text-sm text-muted">{t("onboarding.privacy")}</p>
      <NumberField
        id="weight"
        label={t("body.weight")}
        inputMode="decimal"
        value={values.weightKg}
        error={errors.weightKg}
        onChange={(weightKg) => {
          onEdit({ weightKg });
        }}
      />
      <NumberField
        id="height"
        label={t("body.height")}
        inputMode="decimal"
        value={values.heightCm}
        error={errors.heightCm}
        onChange={(heightCm) => {
          onEdit({ heightCm });
        }}
      />
      <NumberField
        id="birth-year"
        label={t("body.birthYear")}
        inputMode="numeric"
        value={values.birthYear}
        error={errors.birthYear}
        onChange={(birthYear) => {
          onEdit({ birthYear });
        }}
      />
      <SelectField
        id="sex"
        label={t("body.sex")}
        options={SEXES.map((value) => ({ value, label: t(`sex.${value}`) }))}
        value={values.sex}
        error={errors.sex}
        onChange={(value) => {
          onEdit({ sex: isSex(value) ? value : "" });
        }}
      />
      <SelectField
        id="activity"
        label={t("body.activity")}
        options={ACTIVITY_LEVELS.map((value) => ({ value, label: t(`activity.${value}`) }))}
        value={values.activity}
        error={errors.activity}
        onChange={(value) => {
          onEdit({ activity: isActivityLevel(value) ? value : "" });
        }}
      />
      <SelectField
        id="goal"
        label={t("body.goal")}
        options={GOALS.map((value) => ({ value, label: t(`goal.${value}`) }))}
        value={values.goal}
        error={errors.goal}
        onChange={(value) => {
          onEdit({ goal: isGoal(value) ? value : "" });
        }}
      />
    </>
  );
}
