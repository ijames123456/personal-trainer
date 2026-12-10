import { useI18n } from "../i18n/context";
import { card, primaryButton } from "../ui/classes";

interface Props {
  onReload: () => void;
}

/**
 * Banner shown when a new version is waiting. The app never reloads by itself:
 * that could throw away a half-filled form in the middle of a workout.
 * @param props - onReload is called when the user presses the button.
 * @returns the banner.
 */
export function UpdatePrompt({ onReload }: Readonly<Props>) {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-md px-4 pt-4">
      <output className={`block ${card}`}>
        <span className="mb-3 block">{t("update.ready")}</span>
        <button type="button" className={primaryButton} onClick={onReload}>
          {t("update.reload")}
        </button>
      </output>
    </div>
  );
}
