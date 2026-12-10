import { toggleButton } from "../ui/classes";
import { useI18n } from "./context";
import { LANGUAGES, type Language } from "./language";

/** Each language is named in itself, so it can be found from either one. */
const NAMES: Record<Language, string> = { th: "ไทย", en: "EN" };

/**
 * Two buttons to choose the language; `aria-pressed` marks the current one.
 * @returns the buttons.
 */
export function LanguageToggle() {
  const { language, setLanguage, t } = useI18n();
  return (
    <fieldset className="mx-auto flex max-w-md justify-end gap-2 px-4 pt-4">
      <legend className="sr-only">{t("language.label")}</legend>
      {LANGUAGES.map((option) => (
        <button
          key={option}
          type="button"
          lang={option}
          aria-pressed={option === language}
          className={toggleButton}
          onClick={() => {
            setLanguage(option);
          }}
        >
          {NAMES[option]}
        </button>
      ))}
    </fieldset>
  );
}
