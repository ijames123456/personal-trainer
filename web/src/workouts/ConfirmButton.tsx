import { useState } from "react";
import { useI18n } from "../i18n/context";
import type { MessageKey } from "../i18n/messages";
import { dangerButton, secondaryButton } from "../ui/classes";

interface Props {
  start: MessageKey;
  confirm: MessageKey;
  onConfirm: () => void;
}

/**
 * Destroying takes two taps, like DeleteData.
 * @param props - see Props.
 * @returns the button, or the two choices after the first tap.
 */
export function ConfirmButton({ start, confirm, onConfirm }: Readonly<Props>) {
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
        {t(start)}
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <button type="button" className={dangerButton} onClick={onConfirm}>
        {t(confirm)}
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
