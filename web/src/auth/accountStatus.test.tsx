import { render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ApiResult } from "../exercises/types";
import type { Link } from "../sync/owner";
import type { AccountServices } from "../sync/services";
import { AccountBar } from "./AccountBar";
import type { User } from "./api";
import { signedInStatus, useAccountStatus, type AccountStatus } from "./status";

const ANN: User = { id: "u_ann", username: "ann" };
const LINK: Link = { userId: "u_ann", profile: false, training: false };

/**
 * @param me - what GET /me answers.
 * @returns the two services the status reads; the device is linked to ann.
 */
function services(me: Promise<ApiResult<User>>): AccountServices {
  const fake = {
    auth: { me: () => me },
    owner: { read: () => Promise.resolve<Link>({ ...LINK, training: true }) },
  };
  // The hook uses nothing else of the services.
  return fake as unknown as AccountServices;
}

/**
 * @param code - the error code.
 * @returns a failed answer of GET /me.
 */
function failed(code: "unauthorized" | "network"): Promise<ApiResult<User>> {
  return Promise.resolve({ ok: false, error: { code, message: "synthetic" } });
}

describe("account status", () => {
  it("says what was agreed to, and blocks another account's link", () => {
    expect(signedInStatus(ANN, undefined)).toMatchObject({ sync: "off" });
    expect(signedInStatus(ANN, LINK)).toMatchObject({ sync: "off" });
    expect(signedInStatus(ANN, { ...LINK, profile: true })).toMatchObject({ sync: "on" });
    expect(signedInStatus(ANN, { ...LINK, userId: "u_bob", profile: true })).toMatchObject({ sync: "blocked" });
  });

  it.each<[AccountStatus, string]>([
    [{ kind: "signedOut" }, "Not signed in · Sign in"],
    [{ kind: "unknown" }, "Account could not be checked"],
    [{ kind: "signedIn", username: "ann", sync: "on" }, "ann · Sync on"],
    [{ kind: "signedIn", username: "ann", sync: "off" }, "ann · Sync not on yet"],
    [{ kind: "signedIn", username: "ann", sync: "blocked" }, "ann · Cannot sync"],
  ])("shows %o and opens the account", async (status, text) => {
    const open = vi.fn();
    const user = userEvent.setup();
    render(<AccountBar status={status} onOpen={open} />);

    await user.click(screen.getByRole("button", { name: text }));

    expect(open).toHaveBeenCalledOnce();
    expect(screen.getByRole("button")).toHaveAccessibleDescription("Open account");
  });

  it("shows nothing while loading", () => {
    render(<AccountBar status={{ kind: "loading" }} onOpen={vi.fn()} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it.each([
    ["unauthorized", "signedOut"],
    ["network", "unknown"],
  ] as const)("reads the error %s as %s", async (code, kind) => {
    const fake = services(failed(code));
    const { result } = renderHook(() => useAccountStatus(fake, 0));

    await waitFor(() => {
      expect(result.current.status).toEqual({ kind });
    });
  });

  it("reads who is signed in without the account card", async () => {
    const fake = services(Promise.resolve({ ok: true, data: ANN }));
    const { result } = renderHook(() => useAccountStatus(fake, 0));

    await waitFor(() => {
      expect(result.current.status).toEqual({ kind: "signedIn", username: "ann", sync: "on" });
    });
  });

  it("keeps a report that is newer than a slow first answer", async () => {
    let answer: (result: ApiResult<User>) => void = () => undefined;
    const fake = services(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const { result } = renderHook(() => useAccountStatus(fake, 0));

    act(() => {
      result.current.report({ kind: "signedOut" });
    });
    await act(async () => {
      answer({ ok: true, data: ANN });
      // A macrotask: the answer passes several awaits before it is shown.
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(result.current.status).toEqual({ kind: "signedOut" });
  });
});
