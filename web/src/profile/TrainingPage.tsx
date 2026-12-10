import { CheckboxGroup, SelectField } from "./fields";
import { EQUIPMENT, EXPERIENCES, SESSION_MINUTES, TRAINING_DAYS, isExperience } from "./types";
import type { DraftValues, Equipment, Experience, TextChange } from "./types";

const EXPERIENCE_LABELS: Readonly<Record<Experience, string>> = {
  new: "New to training",
  some: "Some experience",
  experienced: "Experienced",
};
const EQUIPMENT_LABELS: Readonly<Record<Equipment, string>> = {
  bodyweight: "Bodyweight only",
  dumbbells: "Dumbbells",
  barbell: "Barbell",
  machines: "Machines",
  bands: "Resistance bands",
};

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
  return (
    <>
      <SelectField
        id="training-days"
        label="Training days per week"
        options={TRAINING_DAYS.map((value) => ({ value, label: value }))}
        value={values.trainingDays}
        error={undefined}
        onChange={(trainingDays) => {
          onEdit({ trainingDays });
        }}
      />
      <SelectField
        id="session-minutes"
        label="Minutes per session"
        options={SESSION_MINUTES.map((value) => ({ value, label: value }))}
        value={values.sessionMinutes}
        error={undefined}
        onChange={(sessionMinutes) => {
          onEdit({ sessionMinutes });
        }}
      />
      <SelectField
        id="experience"
        label="Experience"
        options={EXPERIENCES.map((value) => ({ value, label: EXPERIENCE_LABELS[value] }))}
        value={values.experience}
        error={undefined}
        onChange={(value) => {
          onEdit({ experience: isExperience(value) ? value : "" });
        }}
      />
      <CheckboxGroup
        legend="Equipment"
        options={EQUIPMENT}
        labels={EQUIPMENT_LABELS}
        selected={values.equipment}
        onToggle={onToggle}
      />
    </>
  );
}
