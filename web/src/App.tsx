import { useState } from "react";
import { AppHeader } from "./AppHeader";
import { AccountPanel } from "./auth/AccountPanel";
import { ProfileGate } from "./profile/ProfileGate";
import { Screens } from "./Screens";
import { PwaUpdate } from "./pwa/PwaUpdate";
import { accountServices, syncAfterSave } from "./sync/services";

/**
 * Root component. It also connects the account to the profile, because the
 * profile folder itself may not reach the API.
 * @returns the update banner (when needed), the header, then onboarding or the app.
 */
export function App() {
  const [services] = useState(() => accountServices(indexedDB));
  // Changing the key makes ProfileGate mount again and read the device again.
  const [deviceVersion, setDeviceVersion] = useState(0);

  /** Sends a just-saved profile; a failure waits for the next manual sync. */
  function handleSaved() {
    syncAfterSave(services).catch(() => undefined);
  }

  /** "Delete my data" also signs out; offline, the cookie stays until it expires. */
  function handleDeleted() {
    void services.auth.signOut();
  }

  return (
    <>
      <PwaUpdate />
      <AppHeader>
        <AccountPanel
          services={services}
          onDeviceChanged={() => {
            setDeviceVersion((version) => version + 1);
          }}
        />
      </AppHeader>
      <ProfileGate key={deviceVersion} onSaved={handleSaved} onDeleted={handleDeleted}>
        <Screens />
      </ProfileGate>
    </>
  );
}
