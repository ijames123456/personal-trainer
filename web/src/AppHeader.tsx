import { useId, useState, type ReactNode } from "react";
import { useI18n } from "./i18n/context";
import { LanguageToggle } from "./i18n/LanguageToggle";
import { StorageStatus } from "./storage/StorageStatus";
import { ThemePicker } from "./theme/ThemePicker";
import { card, headerButton } from "./ui/classes";

/**
 * The coloured bar on top of every screen: app name, language switch and the
 * button that opens the settings.
 * @param props - children are shown in the open panel only, so they load nothing
 * until the user asks for the settings.
 * @returns the bar, with the settings panel below it when open.
 */
export function AppHeader({ children }: Readonly<{ children?: ReactNode }>) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const panelId = useId();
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
              aria-controls={panelId}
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
      {/* Hidden, not removed: aria-controls must always point at an element. */}
      <div id={panelId} hidden={!open} className="mx-auto flex max-w-md flex-col gap-4 px-4 pt-4">
        <div className={card}>
          <ThemePicker />
        </div>
        {open && <StorageStatus />}
        {open && children}
      </div>
    </header>
  );
}
