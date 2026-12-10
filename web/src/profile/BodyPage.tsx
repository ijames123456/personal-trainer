import { ACTIVITY_LEVELS, GOALS, SEXES, isActivityLevel, isGoal, isSex } from "../energy/types";
import type { ActivityLevel, Goal, Sex } from "../energy/types";
import { NumberField, SelectField } from "./fields";
import type { DraftValues, FieldErrors, TextChange } from "./types";

const SEX_LABELS: Readonly<Record<Sex, string>> = { male: "Male", female: "Female", unspecified: "Prefer not to say" };
const ACTIVITY_LABELS: Readonly<Record<ActivityLevel, string>> = {
  sedentary: "Sedentary: mostly sitting",
  light: "Light: some walking or 1–3 workouts a week",
  moderate: "Moderate: 3–5 workouts a week",
  active: "Active: hard training most days",
  very_active: "Very active: physical job and hard training",
};
const GOAL_LABELS: Readonly<Record<Goal, string>> = {
  lose: "Lose weight",
  maintain: "Keep weight",
  gain: "Gain weight",
};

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
  return (
    <>
      <p className="text-sm text-muted">
        Saved only on this device, as you type. Not sent to any server. Not encrypted: anyone who can open this browser
        on this device can see it.
      </p>
      <NumberField
        id="weight"
        label="Weight (kg)"
        inputMode="decimal"
        value={values.weightKg}
        error={errors.weightKg}
        onChange={(weightKg) => {
          onEdit({ weightKg });
        }}
      />
      <NumberField
        id="height"
        label="Height (cm)"
        inputMode="decimal"
        value={values.heightCm}
        error={errors.heightCm}
        onChange={(heightCm) => {
          onEdit({ heightCm });
        }}
      />
      <NumberField
        id="birth-year"
        label="Birth year"
        inputMode="numeric"
        value={values.birthYear}
        error={errors.birthYear}
        onChange={(birthYear) => {
          onEdit({ birthYear });
        }}
      />
      <SelectField
        id="sex"
        label="Sex (for the formula only)"
        options={SEXES.map((value) => ({ value, label: SEX_LABELS[value] }))}
        value={values.sex}
        error={errors.sex}
        onChange={(value) => {
          onEdit({ sex: isSex(value) ? value : "" });
        }}
      />
      <SelectField
        id="activity"
        label="Activity level"
        options={ACTIVITY_LEVELS.map((value) => ({ value, label: ACTIVITY_LABELS[value] }))}
        value={values.activity}
        error={errors.activity}
        onChange={(value) => {
          onEdit({ activity: isActivityLevel(value) ? value : "" });
        }}
      />
      <SelectField
        id="goal"
        label="Goal"
        options={GOALS.map((value) => ({ value, label: GOAL_LABELS[value] }))}
        value={values.goal}
        error={errors.goal}
        onChange={(value) => {
          onEdit({ goal: isGoal(value) ? value : "" });
        }}
      />
    </>
  );
}
