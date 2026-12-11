import { useI18n } from "../i18n/context";
import type { MessageKey } from "../i18n/messages";
import { statusBar } from "../ui/classes";
import type { AccountStatus } from "./status";

type SignedInSync = Extract<AccountStatus, { kind: "signedIn" }>["sync"];

const SYNC_KEYS = {
  on: "status.syncOn",
  off: "status.syncOff",
  blocked: "status.syncBlocked",
} as const satisfies Record<SignedInSync, MessageKey>;

interface Props {
  status: AccountStatus;
  /** Opens the account card. */
  onOpen: () => void;
}

/**
 * The line under the header: who is signed in, and the way to the account card.
 * @param props - see Props.
 * @returns a button across the screen; nothing until the status is known.
 */
export function AccountBar({ status, onOpen }: Readonly<Props>) {
  const { t } = useI18n();
  if (status.kind === "loading") return null;
  const text =
    status.kind === "signedIn"
      ? t(SYNC_KEYS[status.sync], { name: status.username })
      : t(status.kind === "unknown" ? "status.unknown" : "status.signedOut");
  return (
    <button type="button" className={statusBar} onClick={onOpen}>
      {text}
    </button>
  );
}
