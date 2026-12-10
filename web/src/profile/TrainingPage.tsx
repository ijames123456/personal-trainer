import { useI18n } from "../i18n/context";
import { CheckboxGroup, SelectField } from "./fields";
import { EQUIPMENT, EXPERIENCES, SESSION_MINUTES, TRAINING_DAYS, isExperience } from "./types";
import type { DraftValues, Equipment, TextChange } from "./types";

interface Props {
  values: DraftValues;
  onEdit: (change: TextChange) => void;
  onToggle: (value: Equipment) => void;
}

/**
 * Page 2: optional training answers.
 * @param props - see Props.
 * @returns the fields.
 */
export function TrainingPage({ values, onEdit, onToggle }: Readonly<Props>) {
  const { t } = useI18n();
  return (
    <>
      <SelectField
        id="training-days"
        label={t("training.days")}
        options={TRAINING_DAYS.map((value) => ({ value, label: value }))}
        value={values.trainingDays}
        error={undefined}
        onChange={(trainingDays) => {
          onEdit({ trainingDays });
        }}
      />
      <SelectField
        id="session-minutes"
        label={t("training.minutes")}
        options={SESSION_MINUTES.map((value) => ({ value, label: value }))}
        value={values.sessionMinutes}
        error={undefined}
        onChange={(sessionMinutes) => {
          onEdit({ sessionMinutes });
        }}
      />
      <SelectField
        id="experience"
        label={t("training.experience")}
        options={EXPERIENCES.map((value) => ({ value, label: t(`experience.${value}`) }))}
        value={values.experience}
        error={undefined}
        onChange={(value) => {
          onEdit({ experience: isExperience(value) ? value : "" });
        }}
      />
      <CheckboxGroup
        legend={t("training.equipment")}
        options={EQUIPMENT}
        labelOf={(value) => t(`equipment.${value}`)}
        selected={values.equipment}
        onToggle={onToggle}
      />
    </>
  );
}
