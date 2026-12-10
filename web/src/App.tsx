import { AppHeader } from "./AppHeader";
import { ProfileGate } from "./profile/ProfileGate";
import { Screens } from "./Screens";
import { PwaUpdate } from "./pwa/PwaUpdate";

/**
 * Root component. Later lessons add routes here.
 * @returns the update banner (when needed), the header, then onboarding or the app.
 */
export function App() {
  return (
    <>
      <PwaUpdate />
      <AppHeader />
      <ProfileGate>
        <Screens />
      </ProfileGate>
    </>
  );
}
