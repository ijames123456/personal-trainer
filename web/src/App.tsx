import { useState } from "react";
import { AppHeader } from "./AppHeader";
import { AccountPanel } from "./auth/AccountPanel";
import { ProfileGate } from "./profile/ProfileGate";
import { Screens } from "./Screens";
import { PwaUpdate } from "./pwa/PwaUpdate";
import { accountServices, syncAfterSave, syncTrainingAfterSave } from "./sync/services";

/**
 * Root component. It also connects the account to the profile, because the
 * profile folder itself may not reach the API.
 * @returns the update banner (when needed), the header, then onboarding or the app.
 */
export function App() {
  const [services] = useState(() => accountServices(indexedDB));
  // Changing the key makes ProfileGate mount again and read the device again.
  const [deviceVersion, setDeviceVersion] = useState(0);

  // Changing this key makes the account card ask the server again.
  const [accountVersion, setAccountVersion] = useState(0);

  // A new number makes the programs screen read the device again.
  const [trainingVersion, setTrainingVersion] = useState(0);

  /** A sync changed workouts or programs on the device. */
  function reloadTraining() {
    setTrainingVersion((version) => version + 1);
  }

  /** Sends a finished workout or a changed program; a failure waits. */
  function handleTrainingSaved() {
    syncTrainingAfterSave(services).then(
      (changed) => {
        if (changed) reloadTraining();
      },
      () => undefined,
    );
  }

  /** Reads the device again after something outside ProfileGate changed it. */
  function reloadDevice() {
    setDeviceVersion((version) => version + 1);
  }

  /**
   * Sends a just-saved profile; a failure waits for the next manual sync.
   * A newer profile from the account replaces the one on screen.
   */
  function handleSaved() {
    syncAfterSave(services).then(
      (changed) => {
        if (changed) reloadDevice();
      },
      () => undefined,
    );
  }

  /** "Delete my data" also signs out; offline, the cookie stays until it expires. */
  function handleDeleted() {
    services.training.cancel();
    void services.auth.signOut().finally(() => {
      setAccountVersion((version) => version + 1);
    });
  }

  return (
    <>
      <PwaUpdate />
      <AppHeader>
        <AccountPanel
          key={accountVersion}
          services={services}
          onDeviceChanged={reloadDevice}
          onTrainingChanged={reloadTraining}
        />
      </AppHeader>
      <ProfileGate key={deviceVersion} onSaved={handleSaved} onDeleted={handleDeleted}>
        <Screens onTrainingSaved={handleTrainingSaved} trainingVersion={trainingVersion} />
      </ProfileGate>
    </>
  );
}
