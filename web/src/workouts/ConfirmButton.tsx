import { useEffect, useRef, useState } from "react";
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
  const startButton = useRef<HTMLButtonElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);

  // Each tap removes the focused button. After the first one the focus goes to
  // the safe choice, so pressing Enter twice cannot destroy anything.
  useEffect(() => {
    if (asking === wasAsking.current) return;
    wasAsking.current = asking;
    (asking ? keepButton : startButton).current?.focus();
  }, [asking]);

  if (!asking) {
    return (
      <button
        ref={startButton}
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
    // Keep comes first: it takes the place of the tapped button, so a double
    // tap lands on the safe choice.
    <div className="flex flex-col gap-2">
      <button
        ref={keepButton}
        type="button"
        className={secondaryButton}
        onClick={() => {
          setAsking(false);
        }}
      >
        {t("delete.keep")}
      </button>
      <button type="button" className={dangerButton} onClick={onConfirm}>
        {t(confirm)}
      </button>
    </div>
  );
}
