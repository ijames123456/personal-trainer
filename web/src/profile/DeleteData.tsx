import { useState } from "react";
import { useI18n } from "../i18n/context";
import { dangerButton, secondaryButton } from "../ui/classes";

/**
 * Deleting takes two taps. `window.confirm` is avoided: it blocks the page and
 * cannot be styled.
 * @param props - onDelete removes the data.
 * @returns the button, or the two choices after the first tap.
 */
export function DeleteData({ onDelete }: Readonly<{ onDelete: () => void }>) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button
        type="button"
        className={dangerButton}
        onClick={() => {
          setAsking(true);
        }}
      >
        {t("delete.start")}
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted">{t("delete.explain")}</p>
      <button type="button" className={dangerButton} onClick={onDelete}>
        {t("delete.confirm")}
      </button>
      <button
        type="button"
        className={secondaryButton}
        onClick={() => {
          setAsking(false);
        }}
      >
        {t("delete.keep")}
      </button>
    </div>
  );
}
