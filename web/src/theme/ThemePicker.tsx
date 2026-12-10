import { useState } from "react";
import { flushSync } from "react-dom";
import { useI18n } from "../i18n/context";
import type { MessageKey } from "../i18n/messages";
import { themeOption } from "../ui/classes";
import { THEMES, applyTheme, readTheme, saveTheme, withFade, type Theme } from "./theme";

const NAME_KEYS: Readonly<Record<Theme, MessageKey>> = {
  ember: "theme.ember",
  volt: "theme.volt",
  electric: "theme.electric",
};

/** Whole class names, so Tailwind can find them. */
const SWATCHES: Readonly<Record<Theme, string>> = {
  ember: "bg-swatch-ember",
  volt: "bg-swatch-volt",
  electric: "bg-swatch-electric",
};

/**
 * Three buttons to choose the colour theme; `aria-pressed` marks the current one.
 * @returns the buttons.
 */
export function ThemePicker() {
  const { t } = useI18n();
  const [theme, setTheme] = useState<Theme>(readTheme);

  /**
   * @param next - the chosen theme.
   */
  function choose(next: Theme) {
    saveTheme(next);
    withFade(() => {
      // flushSync: the pressed button must be in the same snapshot as the colours.
      flushSync(() => {
        setTheme(next);
      });
      applyTheme(next);
    });
  }

  return (
    <fieldset className="flex gap-2">
      <legend className="mb-2 text-sm font-medium text-muted">{t("theme.label")}</legend>
      {THEMES.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === theme}
          className={themeOption}
          onClick={() => {
            choose(option);
          }}
        >
          {/* The tick marks the choice without relying on the border colour. */}
          <span aria-hidden="true" className={`flex size-5 items-center justify-center rounded-full text-xs text-white ${SWATCHES[option]}`}>
            {option === theme && "✓"}
          </span>
          {t(NAME_KEYS[option])}
        </button>
      ))}
    </fieldset>
  );
}
