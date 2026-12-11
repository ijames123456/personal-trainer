// What the line under the header says about the account. It is separate from
// the account card, which only exists while the settings panel is open.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Link } from "../sync/owner";
import type { AccountServices } from "../sync/services";
import type { User } from "./api";

/**
 * `unknown` means the server did not answer: the user may well be signed in.
 * `sync` says what was agreed to, not that the copies are equal right now.
 */
export type AccountStatus =
  | { kind: "loading" }
  | { kind: "signedOut" }
  | { kind: "unknown" }
  | { kind: "signedIn"; username: string; sync: "on" | "off" | "blocked" };

/**
 * @param user - who is signed in.
 * @param link - what this device agreed to send, and to which account.
 * @returns the status; another account's link blocks the sync.
 */
export function signedInStatus(user: User, link: Link | undefined): AccountStatus {
  const status = { kind: "signedIn", username: user.username } as const;
  if (link === undefined) return { ...status, sync: "off" };
  if (link.userId !== user.id) return { ...status, sync: "blocked" };
  return { ...status, sync: link.profile || link.training ? "on" : "off" };
}

/**
 * @param services - the device and the server.
 * @returns the status as the server and the device have it now.
 */
async function readStatus(services: AccountServices): Promise<AccountStatus> {
  const result = await services.auth.me();
  if (!result.ok) return { kind: result.error.code === "unauthorized" ? "signedOut" : "unknown" };
  return signedInStatus(result.data, await services.owner.read());
}

/**
 * @param services - the device and the server.
 * @param version - a new number reads the status again.
 * @returns the status, `report` for the account card to say what it shows, and
 * `refresh` to read the status again.
 */
export function useAccountStatus(services: AccountServices, version: number) {
  const [status, setStatus] = useState<AccountStatus>({ kind: "loading" });
  const [refreshes, setRefreshes] = useState(0);
  // Counts the reports, so a slow first answer cannot replace a newer one.
  const reports = useRef(0);

  useEffect(() => {
    let ignore = false;
    const before = reports.current;
    /** @param next - the answer; dropped when something newer is shown. */
    function show(next: AccountStatus) {
      if (!ignore && reports.current === before) setStatus(next);
    }
    readStatus(services).then(show, () => {
      show({ kind: "unknown" });
    });
    return () => {
      ignore = true;
    };
  }, [services, version, refreshes]);

  /** Takes over what the account card shows. */
  const report = useCallback((next: AccountStatus) => {
    reports.current += 1;
    setStatus(next);
  }, []);

  /** Asks the server and the device again. */
  const refresh = useCallback(() => {
    setRefreshes((count) => count + 1);
  }, []);

  return { status, report, refresh };
}
