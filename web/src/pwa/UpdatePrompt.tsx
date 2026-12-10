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
  return (
    <div className="mx-auto max-w-md px-4 pt-4">
      <output className={`block ${card}`}>
        <span className="mb-3 block">A new version is ready.</span>
        <button type="button" className={primaryButton} onClick={onReload}>
          Reload
        </button>
      </output>
    </div>
  );
}
