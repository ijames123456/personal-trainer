import { ExercisesPage } from "./exercises/ExercisesPage";
import { LanguageToggle } from "./i18n/LanguageToggle";
import { PwaUpdate } from "./pwa/PwaUpdate";

/**
 * Root component. Later lessons add routes here.
 * @returns the update banner (when needed), the language switch and the page.
 */
export function App() {
  return (
    <>
      <PwaUpdate />
      <LanguageToggle />
      <ExercisesPage />
    </>
  );
}
