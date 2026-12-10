import { useState } from "react";
import { useI18n } from "./i18n/context";
import { LanguageToggle } from "./i18n/LanguageToggle";
import { ThemePicker } from "./theme/ThemePicker";
import { card, headerButton } from "./ui/classes";

/**
 * The coloured bar on top of every screen: app name, language switch and the
 * button that opens the theme settings.
 * @returns the bar, with the settings panel below it when open.
 */
export function AppHeader() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <header>
      <div className="bg-bar text-on-bar">
        <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-4 py-3">
          <p className="font-display text-lg font-bold uppercase italic">{t("app.name")}</p>
          <div className="flex items-center gap-1">
            <LanguageToggle />
            <button
              type="button"
              aria-label={t("theme.settings")}
              aria-expanded={open}
              className={headerButton}
              onClick={() => {
                setOpen(!open);
              }}
            >
              <span aria-hidden="true">⚙</span>
            </button>
          </div>
        </div>
      </div>
      {open && (
        <div className="mx-auto max-w-md px-4 pt-4">
          <div className={card}>
            <ThemePicker />
          </div>
        </div>
      )}
    </header>
  );
}
