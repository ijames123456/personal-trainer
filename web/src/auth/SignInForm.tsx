import { useId, useState, type SubmitEvent } from "react";
import type { ApiError } from "../exercises/types";
import { errorKey } from "../i18n/errors";
import { useI18n } from "../i18n/context";
import { control, errorText, label, primaryButton, secondaryButton } from "../ui/classes";
import type { AuthApi, User } from "./api";

interface Props {
  auth: AuthApi;
  onSignedIn: (user: User) => void;
}

/**
 * Name and password, with one button to sign in and one to create an account.
 * The password lives only in this component's state.
 * @param props - see Props.
 * @returns the form.
 */
export function SignInForm({ auth, onSignedIn }: Readonly<Props>) {
  const { t } = useI18n();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<ApiError>();
  const [busy, setBusy] = useState(false);
  const nameId = useId();
  const passwordId = useId();

  /**
   * @param send - which call to make.
   * @returns when the answer is handled.
   */
  async function submit(send: "signIn" | "signUp") {
    setBusy(true);
    const result = await auth[send]({ username, password });
    setBusy(false);
    if (result.ok) {
      onSignedIn(result.data);
      return;
    }
    setError(result.error);
  }

  /** @param event - the submit event of the form. */
  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit("signIn");
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
      <div>
        <label htmlFor={nameId} className={label}>
          {t("account.username")}
        </label>
        <input
          id={nameId}
          className={control}
          autoComplete="username"
          autoCapitalize="none"
          value={username}
          onChange={(event) => {
            setUsername(event.target.value);
          }}
        />
        <p className="mt-1 text-sm text-muted">{t("account.usernameHint")}</p>
      </div>
      <div>
        <label htmlFor={passwordId} className={label}>
          {t("account.password")}
        </label>
        <input
          id={passwordId}
          type="password"
          className={control}
          autoComplete="current-password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
          }}
        />
        <p className="mt-1 text-sm text-muted">{t("account.passwordHint")}</p>
      </div>
      {error !== undefined && <output className={errorText}>{t(errorKey(error))}</output>}
      <button type="submit" className={primaryButton} disabled={busy}>
        {t("account.signIn")}
      </button>
      <button
        type="button"
        className={secondaryButton}
        disabled={busy}
        onClick={() => {
          void submit("signUp");
        }}
      >
        {t("account.signUp")}
      </button>
    </form>
  );
}
