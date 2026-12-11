import { useCallback, useState } from "react";
import { AppHeader } from "./AppHeader";
import { AccountBar } from "./auth/AccountBar";
import { AccountPanel } from "./auth/AccountPanel";
import { useAccountStatus } from "./auth/status";
import { ProfileGate } from "./profile/ProfileGate";
import { Screens } from "./Screens";
import { PwaUpdate } from "./pwa/PwaUpdate";
import { accountServices, syncAfterSave, syncTrainingAfterSave } from "./sync/services";
import { OpenAccountContext } from "./ui/openAccount";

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

  const account = useAccountStatus(services, accountVersion);

  const [openRequest, setOpenRequest] = useState(0);

  // An open card is not remounted: that would lose a sign-out or sync in flight.
  /** Shows the account card. */
  const openAccount = useCallback(() => {
    setOpenRequest((request) => request + 1);
  }, []);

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
      <AppHeader
        openRequest={openRequest}
        status={<AccountBar status={account.status} onOpen={openAccount} />}
        // The card may have gone before it could report a sign-in or sign-out.
        onClose={account.refresh}
      >
        <AccountPanel
          key={accountVersion}
          services={services}
          onDeviceChanged={reloadDevice}
          onTrainingChanged={reloadTraining}
          onStatus={account.report}
        />
      </AppHeader>
      <OpenAccountContext value={openAccount}>
        <ProfileGate key={deviceVersion} onSaved={handleSaved} onDeleted={handleDeleted}>
          <Screens onTrainingSaved={handleTrainingSaved} trainingVersion={trainingVersion} />
        </ProfileGate>
      </OpenAccountContext>
    </>
  );
}
