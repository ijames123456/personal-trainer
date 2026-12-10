import { useCallback, useEffect, useState } from "react";
import type { ApiError, ApiResult } from "../exercises/types";
import { useI18n } from "../i18n/context";
import { errorKey } from "../i18n/errors";
import type { MessageKey } from "../i18n/messages";
import { syncProfile, type SyncOutcome } from "../sync/profileSync";
import type { AccountServices } from "../sync/services";
import { card, errorText, heading, primaryButton, secondaryButton } from "../ui/classes";
import type { User } from "./api";
import { DeleteAccount } from "./DeleteAccount";
import { SignInForm } from "./SignInForm";

/**
 * Who is signed in, and whether this device's data may go to that account:
 * `ask` = not agreed yet, `mine` = agreed, `other` = another account's data.
 */
type State =
  | { kind: "loading" }
  | { kind: "signedOut"; error?: ApiError | undefined; message?: MessageKey }
  | { kind: "signedIn"; user: User; link: "ask" | "mine" | "other"; message?: MessageKey };

type SignedIn = Extract<State, { kind: "signedIn" }>;

const OUTCOME_MESSAGES = {
  synced: "account.synced",
  pending: "account.pending",
  empty: "account.noProfile",
} as const satisfies Record<Exclude<SyncOutcome["kind"], "failed">, MessageKey>;

/**
 * @param owner - the account that agreed before, if any.
 * @param user - the signed-in account.
 * @returns how this device relates to the account.
 */
function linkOf(owner: string | undefined, user: User): SignedIn["link"] {
  if (owner === undefined) return "ask";
  return owner === user.id ? "mine" : "other";
}

interface Props {
  services: AccountServices;
  /** Called when the data on the device was changed or removed. */
  onDeviceChanged: () => void;
}

/**
 * Sign-in, consent, sync and account deletion.
 * @param props - see Props.
 * @returns the account card.
 */
export function AccountPanel({ services, onDeviceChanged }: Readonly<Props>) {
  const { t } = useI18n();
  const [state, setState] = useState<State>({ kind: "loading" });

  /** Shows the account of `user`, reading what the device agreed to before. */
  const enter = useCallback(
    async (user: User) => {
      const owner = await services.owner.read();
      setState({ kind: "signedIn", user, link: linkOf(owner, user) });
    },
    [services],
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
      if (!ignore) setState({ kind: "signedOut" });
    });
    return () => {
      ignore = true;
    };
  }, [services, enter]);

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
   * @returns when the sync is done and shown.
   */
  async function sync(current: SignedIn) {
    // "Delete my data" may have removed the agreement since this card was drawn.
    const owner = await services.owner.read();
    if (owner !== current.user.id) {
      setState({ kind: "signedIn", user: current.user, link: linkOf(owner, current.user) });
      return;
    }
    const outcome = await syncProfile(services);
    if (outcome.kind === "failed") {
      setState({ ...current, link: "mine", message: errorKey(outcome.error) });
      return;
    }
    setState({ ...current, link: "mine", message: OUTCOME_MESSAGES[outcome.kind] });
    if (outcome.kind === "synced" && outcome.changedDevice) onDeviceChanged();
  }

  /**
   * @param current - the signed-in screen.
   * @returns when the consent is stored and the first sync is done.
   */
  async function agree(current: SignedIn) {
    await services.owner.write(current.user.id);
    await sync(current);
  }

  /**
   * @param current - the signed-in screen.
   * @param ending - the running sign-out call.
   * @returns when the answer is shown.
   */
  async function leave(current: SignedIn, ending: Promise<ApiResult<true>>) {
    const result = await ending;
    if (result.ok) {
      setState({ kind: "signedOut" });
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
    const result = await services.auth.deleteAccount(password);
    if (!result.ok) {
      setState({ ...current, message: errorKey(result.error) });
      return;
    }
    // The account is gone now, whatever happens to the device.
    setState({ kind: "signedOut" });
    // Another account's data stays. Data not linked to any account goes too.
    if (current.link === "other") return;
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
   * @returns the buttons of a signed-in user.
   */
  function signedIn(current: SignedIn) {
    const { user, link, message } = current;
    return (
      <div className="flex flex-col gap-3">
        <p>{t("account.signedInAs", { name: user.username })}</p>
        {link === "ask" && (
          <>
            <p className="text-sm text-muted">{t("account.consent", { name: user.username })}</p>
            <button
              type="button"
              className={primaryButton}
              onClick={() => {
                attempt(current, () => agree(current));
              }}
            >
              {t("account.consentYes")}
            </button>
          </>
        )}
        {link === "mine" && (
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
        {link === "other" && <p className="text-sm text-danger">{t("account.otherOwner")}</p>}
        {message !== undefined && <output className={errorText}>{t(message)}</output>}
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
                setState({ kind: "signedIn", user, link: "ask", message: "account.cannotStore" });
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
