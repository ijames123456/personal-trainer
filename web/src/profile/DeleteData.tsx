import { useState } from "react";
import { dangerButton, secondaryButton } from "../ui/classes";

/**
 * Deleting takes two taps. `window.confirm` is avoided: it blocks the page and
 * cannot be styled.
 * @param props - onDelete removes the data.
 * @returns the button, or the two choices after the first tap.
 */
export function DeleteData({ onDelete }: Readonly<{ onDelete: () => void }>) {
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
        Delete my data
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted">
        Removes the profile and the draft from this browser only. Saved exercise lists stay.
      </p>
      <button type="button" className={dangerButton} onClick={onDelete}>
        Delete profile and draft
      </button>
      <button
        type="button"
        className={secondaryButton}
        onClick={() => {
          setAsking(false);
        }}
      >
        Keep
      </button>
    </div>
  );
}
