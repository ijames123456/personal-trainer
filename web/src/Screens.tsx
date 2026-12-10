import { useState } from "react";
import { ExercisesPage } from "./exercises/ExercisesPage";
import { useI18n } from "./i18n/context";
import { InBodyImport } from "./inbody/InBodyImport";
import { secondaryButton } from "./ui/classes";

/**
 * Switches between the two screens. There is no router yet, so there is no URL
 * and the browser's Back button does not return from the import screen.
 * @returns the main screen or the import screen.
 */
export function Screens() {
  const { t } = useI18n();
  const [screen, setScreen] = useState<"main" | "inbody">("main");
  if (screen === "inbody") {
    return (
      <InBodyImport
        onBack={() => {
          setScreen("main");
        }}
      />
    );
  }
  return (
    <>
      <div className="mx-auto max-w-md px-4 pt-4">
        <button
          type="button"
          className={secondaryButton}
          onClick={() => {
            setScreen("inbody");
          }}
        >
          {t("nav.inbody")}
        </button>
      </div>
      <ExercisesPage />
    </>
  );
}
