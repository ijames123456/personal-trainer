import { ExercisesPage } from "./exercises/ExercisesPage";
import { ProfileGate } from "./profile/ProfileGate";
import { PwaUpdate } from "./pwa/PwaUpdate";

/**
 * Root component. Later lessons add routes here.
 * @returns the update banner (when needed), then onboarding or the app.
 */
export function App() {
  return (
    <>
      <PwaUpdate />
      <ProfileGate>
        <ExercisesPage />
      </ProfileGate>
    </>
  );
}
