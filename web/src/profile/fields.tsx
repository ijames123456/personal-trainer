// Form controls shared by the three pages. All are controlled and stateless.
import { useI18n } from "../i18n/context";
import { checkbox, checkboxRow, control, errorText, label as labelClass } from "../ui/classes";
import type { FieldMessage } from "./types";

/** One entry of a select. */
export interface Option {
  value: string;
  label: string;
}

interface FieldProps {
  id: string;
  label: string;
  value: string;
  error: FieldMessage | undefined;
  onChange: (value: string) => void;
}

/**
 * @param props - the field id and its error.
 * @returns the attributes that connect a control to its error message.
 */
function invalidAttributes({ id, error }: Readonly<Pick<FieldProps, "id" | "error">>) {
  return { "aria-invalid": error !== undefined, "aria-describedby": error === undefined ? undefined : `${id}-error` };
}

/**
 * @param props - the field id and its error.
 * @returns the error message, or nothing.
 */
function FieldError({ id, error }: Readonly<Pick<FieldProps, "id" | "error">>) {
  const { t } = useI18n();
  if (error === undefined) return null;
  return (
    <output id={`${id}-error`} className={errorText}>
      {t(error.key, error.params)}
    </output>
  );
}

/**
 * A text input with a number keypad. `type="number"` is avoided: it hides what
 * the user typed when it cannot parse it.
 * @param props - see FieldProps; inputMode picks the keypad.
 * @returns the labelled input.
 */
export function NumberField(props: Readonly<FieldProps & { inputMode: "decimal" | "numeric" }>) {
  return (
    <div>
      <label htmlFor={props.id} className={labelClass}>
        {props.label}
      </label>
      <input
        id={props.id}
        className={control}
        inputMode={props.inputMode}
        // Keeps health data out of the browser's form history.
        autoComplete="off"
        value={props.value}
        onChange={(e) => {
          props.onChange(e.target.value);
        }}
        {...invalidAttributes(props)}
      />
      <FieldError id={props.id} error={props.error} />
    </div>
  );
}

/**
 * @param props - see FieldProps; options are the choices after "Choose…".
 * @returns the labelled select.
 */
export function SelectField(props: Readonly<FieldProps & { options: readonly Option[] }>) {
  const { t } = useI18n();
  return (
    <div>
      <label htmlFor={props.id} className={labelClass}>
        {props.label}
      </label>
      <select
        id={props.id}
        className={control}
        autoComplete="off"
        value={props.value}
        onChange={(e) => {
          props.onChange(e.target.value);
        }}
        {...invalidAttributes(props)}
      >
        <option value="">{t("form.choose")}</option>
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <FieldError id={props.id} error={props.error} />
    </div>
  );
}

interface CheckboxGroupProps<T extends string> {
  legend: string;
  options: readonly T[];
  labelOf: (value: T) => string;
  selected: readonly T[];
  onToggle: (value: T) => void;
}

/**
 * @param props - see CheckboxGroupProps.
 * @returns one checkbox per option.
 */
export function CheckboxGroup<T extends string>(props: Readonly<CheckboxGroupProps<T>>) {
  return (
    <fieldset>
      <legend className={labelClass}>{props.legend}</legend>
      {props.options.map((option) => (
        <label key={option} className={checkboxRow}>
          <input
            type="checkbox"
            className={checkbox}
            autoComplete="off"
            checked={props.selected.includes(option)}
            onChange={() => {
              props.onToggle(option);
            }}
          />
          {props.labelOf(option)}
        </label>
      ))}
    </fieldset>
  );
}
