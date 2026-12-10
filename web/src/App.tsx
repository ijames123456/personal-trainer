import { ExercisesPage } from "./exercises/ExercisesPage";
import { InBodyCheck } from "./inbody/InBodyCheck";
import { LanguageToggle } from "./i18n/LanguageToggle";
import { ProfileGate } from "./profile/ProfileGate";
import { PwaUpdate } from "./pwa/PwaUpdate";

/**
 * Root component. Later lessons add routes here.
 * @returns the update banner (when needed), the language switch, then onboarding or the app.
 */
export function App() {
  return (
    <>
      <PwaUpdate />
      <LanguageToggle />
      <ProfileGate>
        <InBodyCheck />
        <ExercisesPage />
      </ProfileGate>
    </>
  );
}
