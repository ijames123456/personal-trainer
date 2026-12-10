import { useId, useState, type SubmitEvent } from "react";
import { useI18n } from "../i18n/context";
import { control, dangerButton, label, secondaryButton } from "../ui/classes";

/**
 * Deleting the account needs a tap and then the password.
 * @param props - onDelete gets the password.
 * @returns the button, or the confirmation form.
 */
export function DeleteAccount({ onDelete }: Readonly<{ onDelete: (password: string) => void }>) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState("");
  const passwordId = useId();

  /** @param event - the submit event of the form. */
  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    onDelete(password);
  }

  if (!asking) {
    return (
      <button
        type="button"
        className={dangerButton}
        onClick={() => {
          setAsking(true);
        }}
      >
        {t("account.deleteStart")}
      </button>
    );
  }
  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-2">
      <p className="text-sm text-muted">{t("account.deleteExplain")}</p>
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
      <button type="submit" className={dangerButton}>
        {t("account.deleteConfirm")}
      </button>
      <button
        type="button"
        className={secondaryButton}
        onClick={() => {
          setAsking(false);
        }}
      >
        {t("delete.keep")}
      </button>
    </form>
  );
}
