import { useCallback, useEffect, useState } from "react";
import type { ApiError, ApiResult } from "../exercises/types";
import { useI18n } from "../i18n/context";
import { errorKey } from "../i18n/errors";
import type { MessageKey } from "../i18n/messages";
import { syncProfile, type SyncOutcome } from "../sync/profileSync";
import type { Consent, Link } from "../sync/owner";
import type { AccountServices } from "../sync/services";
import { changedDevice, type TrainingOutcome } from "../sync/trainingSync";
import { card, errorText, heading, primaryButton, secondaryButton } from "../ui/classes";
import type { User } from "./api";
import { DeleteAccount } from "./DeleteAccount";
import { SignInForm } from "./SignInForm";
import { signedInStatus, type AccountStatus } from "./status";

/** A line of the sync report. */
interface Note {
  key: MessageKey;
  values?: Record<string, number>;
}

/**
 * Who is signed in, and what this device may send to that account. `link` is
 * undefined while nothing was agreed; another account's link blocks everything.
 */
type State =
  | { kind: "loading" }
  | { kind: "signedOut"; error?: ApiError | undefined; message?: MessageKey; unread?: boolean }
  | { kind: "signedIn"; user: User; link: Link | undefined; message?: MessageKey; notes?: Note[]; unread?: boolean };

type SignedIn = Extract<State, { kind: "signedIn" }>;

const OUTCOME_MESSAGES = {
  synced: "account.synced",
  pending: "account.pending",
  empty: "account.noProfile",
} as const satisfies Record<Exclude<SyncOutcome["kind"], "failed">, MessageKey>;

/**
 * @param count - how many.
 * @param key - the message.
 * @returns the line, or nothing for zero.
 */
function counted(count: number, key: MessageKey): Note[] {
  return count === 0 ? [] : [{ key, values: { count } }];
}

/**
 * @param outcome - what the training sync did.
 * @returns the lines to show.
 */
function trainingNotes(outcome: TrainingOutcome): Note[] {
  if (outcome.kind === "failed") return [{ key: errorKey(outcome.error) }];
  if (outcome.kind === "busy") return [{ key: "sync.busy" }];
  if (outcome.kind === "notAllowed") return [{ key: "sync.notAllowed" }];
  if (outcome.kind !== "done") return [];
  return [
    { key: "sync.trainingDone", values: { up: outcome.uploaded, down: outcome.downloaded } },
    ...counted(outcome.waiting, "sync.waiting"),
    ...counted(outcome.rejected, "sync.rejected"),
    ...counted(outcome.conflicts, "sync.conflicts"),
  ];
}

interface Props {
  services: AccountServices;
  /** Called when the data on the device was changed or removed. */
  onDeviceChanged: () => void;
  /** Called when a sync changed workouts or programs. */
  onTrainingChanged?: () => void;
  /** Told what the card shows, for the line under the header. */
  onStatus?: (status: AccountStatus) => void;
}

/**
 * @param state - a screen that has loaded.
 * @returns the same, in the words of the line under the header.
 */
function statusOf(state: Exclude<State, { kind: "loading" }>): AccountStatus {
  // `unread`: the device or the server could not say, so neither can the line.
  if (state.unread === true) return { kind: "unknown" };
  if (state.kind === "signedIn") return signedInStatus(state.user, state.link);
  return { kind: state.error === undefined ? "signedOut" : "unknown" };
}

/**
 * Sign-in, consent, sync and account deletion.
 * @param props - see Props.
 * @returns the account card.
 */
export function AccountPanel({
  services,
  onDeviceChanged,
  onTrainingChanged,
  onStatus,
}: Readonly<Props>) {
  const { t } = useI18n();
  const [state, setState] = useState<State>({ kind: "loading" });

  /** Shows the account of `user`, reading what the device agreed to before. */
  const enter = useCallback(
    async (user: User) => {
      const link = await services.owner.read();
      setState({ kind: "signedIn", user, link });
      // Told directly too: the card may be closed by now, and then no effect runs.
      onStatus?.(signedInStatus(user, link));
    },
    [services, onStatus],
  );

  useEffect(() => {
    let ignore = false;
    /** @returns when the first screen is set. */
    async function load() {
      const result = await services.auth.me();
      if (ignore) return;
      if (result.ok) {
        await enter(result.data);
        return;
      }
      const error = result.error.code === "unauthorized" ? undefined : result.error;
      setState({ kind: "signedOut", error });
    }
    load().catch(() => {
      if (!ignore) setState({ kind: "signedOut", unread: true });
    });
    return () => {
      ignore = true;
    };
  }, [services, enter]);

  useEffect(() => {
    if (state.kind !== "loading") onStatus?.(statusOf(state));
  }, [state, onStatus]);

  /**
   * Runs storage work, and says so when the device could not do it.
   * @param current - the signed-in screen.
   * @param work - what to do.
   */
  function attempt(current: SignedIn, work: () => Promise<void>) {
    work().catch(() => {
      setState({ ...current, message: "account.cannotStore" });
    });
  }

  /**
   * @param current - the signed-in screen.
   * @returns the screen after the profile was synced.
   */
  async function syncOwnProfile(current: SignedIn): Promise<SignedIn> {
    const outcome = await syncProfile(services);
    if (outcome.kind === "failed") return { ...current, message: errorKey(outcome.error) };
    if (outcome.kind === "synced" && outcome.changedDevice) onDeviceChanged();
    return { ...current, message: OUTCOME_MESSAGES[outcome.kind] };
  }

  /**
   * @param current - the signed-in screen.
   * @returns the screen after the training log was synced.
   */
  async function syncOwnTraining(current: SignedIn): Promise<SignedIn> {
    const outcome = await services.training.run();
    if (changedDevice(outcome)) onTrainingChanged?.();
    // Consent withdrawn meanwhile is not a matter of signing in.
    const withdrawn = outcome.kind === "notAllowed" && (await services.owner.read())?.training !== true;
    return { ...current, notes: withdrawn ? [] : trainingNotes(outcome) };
  }

  /**
   * Syncs what the account agreed to.
   * @param current - the signed-in screen.
   * @returns when the sync is done and shown.
   */
  async function sync(current: SignedIn) {
    // "Delete my data" may have removed the agreement since this card was drawn.
    const link = await services.owner.read();
    let next: SignedIn = { kind: "signedIn", user: current.user, link };
    if (link?.userId === current.user.id) {
      if (link.profile) next = await syncOwnProfile(next);
      if (link.training) next = await syncOwnTraining(next);
    }
    // The consents may have changed while the sync ran: show them as they are now.
    const latest = await services.owner.read();
    // A sign-out or a delete during the sync has already drawn another screen.
    setState((shown) =>
      shown.kind === "signedIn" && shown.user.id === current.user.id ? { ...next, link: latest } : shown,
    );
  }

  /**
   * @param current - the signed-in screen.
   * @param consent - what the user agrees to.
   * @returns when the consent is stored and the first sync is done.
   */
  async function agree(current: SignedIn, consent: Consent) {
    await services.owner.agree(current.user.id, consent);
    onStatus?.(signedInStatus(current.user, await services.owner.read()));
    await sync(current);
  }

  /**
   * @param current - the signed-in screen.
   * @returns when the training consent is taken back; a running sync stops.
   */
  async function withdrawTraining(current: SignedIn) {
    services.training.cancel();
    await services.owner.withdraw("training");
    // Again: a save may have started a pass while the consent was being stored.
    services.training.cancel();
    const link = await services.owner.read();
    setState({ kind: "signedIn", user: current.user, link });
    onStatus?.(signedInStatus(current.user, link));
  }

  /**
   * @param current - the signed-in screen.
   * @param ending - the running sign-out call.
   * @returns when the answer is shown.
   */
  async function leave(current: SignedIn, ending: Promise<ApiResult<true>>) {
    services.training.cancel();
    const result = await ending;
    if (result.ok) {
      setState({ kind: "signedOut" });
      onStatus?.({ kind: "signedOut" });
      return;
    }
    setState({ ...current, message: errorKey(result.error) });
  }

  /**
   * @param current - the signed-in screen.
   * @param password - typed again.
   * @returns when the account and the device data are gone, or the error is shown.
   */
  async function remove(current: SignedIn, password: string) {
    services.training.cancel();
    const result = await services.auth.deleteAccount(password);
    if (!result.ok) {
      setState({ ...current, message: errorKey(result.error) });
      return;
    }
    // The account is gone now, whatever happens to the device.
    setState({ kind: "signedOut" });
    onStatus?.({ kind: "signedOut" });
    // Another account's data stays. Data not linked to any account goes too.
    if (current.link !== undefined && current.link.userId !== current.user.id) return;
    try {
      await services.store.deleteAll();
    } catch {
      setState({ kind: "signedOut", message: "account.cannotStore" });
      return;
    }
    onDeviceChanged();
  }

  /**
   * @param current - the signed-in screen.
   * @param consent - what to ask for.
   * @returns the question and its button.
   */
  function question(current: SignedIn, consent: Consent) {
    const profile = consent === "profile";
    return (
      <>
        <p className="text-sm text-muted">
          {t(profile ? "account.consent" : "account.trainingConsent", { name: current.user.username })}
        </p>
        <button
          type="button"
          className={secondaryButton}
          onClick={() => {
            attempt(current, () => agree(current, consent));
          }}
        >
          {t(profile ? "account.consentYes" : "account.trainingConsentYes")}
        </button>
      </>
    );
  }

  /**
   * @param current - a screen of the account that may use this device.
   * @returns the sync button and the questions not yet answered.
   */
  function syncing(current: SignedIn) {
    const { link } = current;
    const training = link?.training === true;
    return (
      <>
        {link !== undefined && (link.profile || training) && (
          <button
            type="button"
            className={primaryButton}
            onClick={() => {
              attempt(current, () => sync(current));
            }}
          >
            {t("account.sync")}
          </button>
        )}
        {link?.profile !== true && question(current, "profile")}
        {!training && question(current, "training")}
        {training && (
          <button
            type="button"
            className={secondaryButton}
            onClick={() => {
              attempt(current, () => withdrawTraining(current));
            }}
          >
            {t("account.trainingWithdraw")}
          </button>
        )}
      </>
    );
  }

  /**
   * @param current - the signed-in screen.
   * @returns the buttons of a signed-in user.
   */
  function signedIn(current: SignedIn) {
    const { user, link, message, notes = [] } = current;
    const other = link !== undefined && link.userId !== user.id;
    return (
      <div className="flex flex-col gap-3">
        <p>{t("account.signedInAs", { name: user.username })}</p>
        {other ? <p className="text-sm text-danger">{t("account.otherOwner")}</p> : syncing(current)}
        {message !== undefined && <output className={errorText}>{t(message)}</output>}
        {notes.map((note) => (
          <output key={note.key} className={errorText}>
            {t(note.key, note.values)}
          </output>
        ))}
        <button
          type="button"
          className={secondaryButton}
          onClick={() => {
            attempt(current, () => leave(current, services.auth.signOut()));
          }}
        >
          {t("account.signOut")}
        </button>
        <button
          type="button"
          className={secondaryButton}
          onClick={() => {
            attempt(current, () => leave(current, services.auth.signOutAll()));
          }}
        >
          {t("account.signOutAll")}
        </button>
        <DeleteAccount
          onDelete={(password) => {
            attempt(current, () => remove(current, password));
          }}
        />
      </div>
    );
  }

  if (state.kind === "loading") return null;
  return (
    <section className={card}>
      <h2 className={heading}>{t("account.heading")}</h2>
      {state.kind === "signedOut" ? (
        <>
          {state.error !== undefined && <output className={errorText}>{t(errorKey(state.error))}</output>}
          {state.message !== undefined && <output className={errorText}>{t(state.message)}</output>}
          <SignInForm
            auth={services.auth}
            onSignedIn={(user) => {
              enter(user).catch(() => {
                setState({ kind: "signedIn", user, link: undefined, message: "account.cannotStore", unread: true });
              });
            }}
          />
        </>
      ) : (
        signedIn(state)
      )}
    </section>
  );
}
