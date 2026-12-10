import { ExercisesPage } from "./exercises/ExercisesPage";
import { PwaUpdate } from "./pwa/PwaUpdate";

/**
 * Root component. Later lessons add routes here.
 * @returns the update banner (when needed) and the Exercise page.
 */
export function App() {
  return (
    <>
      <PwaUpdate />
      <ExercisesPage />
    </>
  );
}
