import { useI18n } from "../i18n/context";
import { CheckboxGroup, NumberField } from "./fields";
import { INJURIES } from "./types";
import type { DraftValues, FieldErrors, Injury, TextChange } from "./types";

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
  const { t } = useI18n();
  return (
    <>
      <NumberField
        id="body-fat"
        label={t("extras.bodyFat")}
        inputMode="decimal"
        value={values.bodyFatPercent}
        error={errors.bodyFatPercent}
        onChange={(bodyFatPercent) => {
          onEdit({ bodyFatPercent });
        }}
      />
      <CheckboxGroup
        legend={t("extras.injuries")}
        options={INJURIES}
        labelOf={(value) => t(`injury.${value}`)}
        selected={values.injuries}
        onToggle={onToggle}
      />
    </>
  );
}
