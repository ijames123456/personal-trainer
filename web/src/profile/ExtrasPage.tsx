import { CheckboxGroup, NumberField } from "./fields";
import { INJURIES } from "./types";
import type { DraftValues, FieldErrors, Injury, TextChange } from "./types";

const INJURY_LABELS: Readonly<Record<Injury, string>> = {
  knee: "Knee",
  lower_back: "Lower back",
  shoulder: "Shoulder",
  wrist: "Wrist",
  other: "Other",
};

interface Props {
  values: DraftValues;
  errors: FieldErrors;
  onEdit: (change: TextChange) => void;
  onToggle: (value: Injury) => void;
}

/**
 * Page 3: optional extras.
 * @param props - see Props.
 * @returns the fields.
 */
export function ExtrasPage({ values, errors, onEdit, onToggle }: Readonly<Props>) {
  return (
    <>
      <NumberField
        id="body-fat"
        label="Measured body fat (%)"
        inputMode="decimal"
        value={values.bodyFatPercent}
        error={errors.bodyFatPercent}
        onChange={(bodyFatPercent) => {
          onEdit({ bodyFatPercent });
        }}
      />
      <CheckboxGroup
        legend="Injuries to take care of"
        options={INJURIES}
        labels={INJURY_LABELS}
        selected={values.injuries}
        onToggle={onToggle}
      />
    </>
  );
}
