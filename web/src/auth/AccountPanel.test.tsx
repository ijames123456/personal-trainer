import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ApiResult } from "../exercises/types";
import { PROFILE, fakeStore } from "../profile/testData";
import type { Link, OwnerStore } from "../sync/owner";
import type { ProfileApi, RemoteProfile } from "../sync/profileApi";
import type { TrainingRunner } from "../sync/runner";
import { AccountPanel } from "./AccountPanel";
import type { AuthApi, User } from "./api";

const ANN: User = { id: "u_ann", username: "ann" };

/**
 * @param initial - the account the device belongs to.
 * @returns a fake that remembers what was written, as the real store does.
 */
function fakeOwner(initial: string | undefined) {
  let link: Link | undefined = initial === undefined ? undefined : { userId: initial, profile: true, training: false };
  return {
    read: vi.fn<OwnerStore["read"]>(() => Promise.resolve(link)),
    agree: vi.fn<OwnerStore["agree"]>((userId, consent) => {
      link = { ...(link ?? { userId, profile: false, training: false }), [consent]: true };
      return Promise.resolve();
    }),
    withdraw: vi.fn<OwnerStore["withdraw"]>((consent) => {
      if (link !== undefined) link = { ...link, [consent]: false };
      return Promise.resolve();
    }),
  };
}

/**
 * @param me - what GET /me answers.
 * @param owner - the account the device belongs to.
 * @returns fake services; the account has no profile yet.
 */
function fakeServices(me: ApiResult<User>, owner?: string) {
  const ok = () => Promise.resolve<ApiResult<true>>({ ok: true, data: true });
  const user = () => Promise.resolve<ApiResult<User>>({ ok: true, data: ANN });
  return {
    auth: {
      me: vi.fn<AuthApi["me"]>(() => Promise.resolve(me)),
      signIn: vi.fn<AuthApi["signIn"]>(user),
      signUp: vi.fn<AuthApi["signUp"]>(user),
      signOut: vi.fn<AuthApi["signOut"]>(ok),
      signOutAll: vi.fn<AuthApi["signOutAll"]>(ok),
      deleteAccount: vi.fn<AuthApi["deleteAccount"]>(ok),
    },
    api: {
      get: vi.fn<ProfileApi["get"]>(() =>
        Promise.resolve<ApiResult<RemoteProfile>>({ ok: false, error: { code: "not_found", message: "none" } }),
      ),
      put: vi.fn<ProfileApi["put"]>((data) => Promise.resolve({ ok: true, data })),
    },
    store: fakeStore({ profile: PROFILE }),
    owner: fakeOwner(owner),
    training: {
      run: vi.fn<TrainingRunner["run"]>(() => Promise.resolve({ kind: "busy" })),
      cancel: vi.fn<TrainingRunner["cancel"]>(),
    },
  };
}

const SIGNED_OUT: ApiResult<User> = { ok: false, error: { code: "unauthorized", message: "sign in first" } };
const SIGNED_IN: ApiResult<User> = { ok: true, data: ANN };

describe("AccountPanel", () => {
  it("signs in and sends nothing before the user agrees", async () => {
    const services = fakeServices(SIGNED_OUT);
    const user = userEvent.setup();
    render(<AccountPanel services={services} onDeviceChanged={vi.fn()} />);

    await user.type(await screen.findByLabelText("Username"), "ann");
    await user.type(screen.getByLabelText("Password"), "synthetic password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Signed in as ann")).toBeInTheDocument();
    expect(services.api.put).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Yes, keep my profile in this account" }));
    expect(await screen.findByText("The profile is up to date.")).toBeInTheDocument();
    expect(services.owner.agree).toHaveBeenCalledWith("u_ann", "profile");
    expect(services.training.run).not.toHaveBeenCalled();
    expect(services.api.put).toHaveBeenCalledOnce();
  });

  it("reports what it shows, for the line under the header", async () => {
    const services = fakeServices(SIGNED_IN);
    const onStatus = vi.fn();
    const user = userEvent.setup();
    render(<AccountPanel services={services} onDeviceChanged={vi.fn()} onStatus={onStatus} />);

    await user.click(await screen.findByRole("button", { name: "Sign out" }));

    await screen.findByLabelText("Username");
    expect(onStatus).toHaveBeenLastCalledWith({ kind: "signedOut" });
  });

  it("reports a sign-out that ends after the card was closed", async () => {
    const services = fakeServices(SIGNED_IN);
    let finish: (result: ApiResult<true>) => void = () => undefined;
    services.auth.signOut.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const onStatus = vi.fn();
    const user = userEvent.setup();
    const { unmount } = render(<AccountPanel services={services} onDeviceChanged={vi.fn()} onStatus={onStatus} />);

    await user.click(await screen.findByRole("button", { name: "Sign out" }));
    unmount();
    finish({ ok: true, data: true });

    await waitFor(() => {
      expect(onStatus).toHaveBeenLastCalledWith({ kind: "signedOut" });
    });
  });

  it("does not report signed out when the device cannot be read", async () => {
    const services = fakeServices(SIGNED_IN);
    services.owner.read.mockRejectedValue(new Error("synthetic"));
    const onStatus = vi.fn();
    render(<AccountPanel services={services} onDeviceChanged={vi.fn()} onStatus={onStatus} />);

    await screen.findByLabelText("Username");
    expect(onStatus.mock.calls).toEqual([[{ kind: "unknown" }]]);
  });

  it("never offers to upload another account's data", async () => {
    const services = fakeServices(SIGNED_IN, "u_bob");
    render(<AccountPanel services={services} onDeviceChanged={vi.fn()} />);

    expect(await screen.findByText(/belongs to another account/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /keep my profile|Sync/ })).not.toBeInTheDocument();
  });

  it("does not download after the device forgot the account", async () => {
    const services = fakeServices(SIGNED_IN, "u_ann");
    const user = userEvent.setup();
    render(<AccountPanel services={services} onDeviceChanged={vi.fn()} />);
    const sync = await screen.findByRole("button", { name: "Sync now" });

    services.owner.read.mockResolvedValue(undefined);
    await user.click(sync);

    expect(await screen.findByRole("button", { name: /keep my profile/ })).toBeInTheDocument();
    expect(services.api.get).not.toHaveBeenCalled();
  });

  it("asks for the password before it deletes the account and the device data", async () => {
    const services = fakeServices(SIGNED_IN, "u_ann");
    const changed = vi.fn();
    const user = userEvent.setup();
    render(<AccountPanel services={services} onDeviceChanged={changed} />);

    await user.click(await screen.findByRole("button", { name: "Delete account" }));
    await user.type(screen.getByLabelText("Password"), "synthetic password");
    await user.click(screen.getByRole("button", { name: "Delete account for ever" }));

    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(services.auth.deleteAccount).toHaveBeenCalledWith("synthetic password");
    expect(services.store.deleteAll).toHaveBeenCalledOnce();
    expect(changed).toHaveBeenCalledOnce();
  });

  it("asks for the training consent on its own, and sends no profile with it", async () => {
    const services = fakeServices(SIGNED_IN);
    const user = userEvent.setup();
    render(<AccountPanel services={services} onDeviceChanged={vi.fn()} />);

    await user.click(await screen.findByRole("button", { name: "Yes, keep my training in this account" }));

    expect(await screen.findByText(/A workout is in progress/)).toBeInTheDocument();
    expect(services.owner.agree).toHaveBeenCalledWith("u_ann", "training");
    expect(services.api.put).not.toHaveBeenCalled();
    expect(services.training.run).toHaveBeenCalledOnce();
  });

  it("stops the running sync when the consent is withdrawn or the user signs out", async () => {
    const services = fakeServices(SIGNED_IN);
    await services.owner.agree("u_ann", "training");
    const user = userEvent.setup();
    render(<AccountPanel services={services} onDeviceChanged={vi.fn()} />);

    await user.click(await screen.findByRole("button", { name: "Stop syncing training" }));
    expect(services.owner.withdraw).toHaveBeenCalledWith("training");
    expect(services.training.cancel).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(services.training.cancel).toHaveBeenCalledTimes(3);
  });

  it("shows the consent as it is when a sync ends, not as it was when it began", async () => {
    const services = fakeServices(SIGNED_IN);
    await services.owner.agree("u_ann", "training");
    services.training.run.mockImplementation(async () => {
      await services.owner.withdraw("training");
      return { kind: "stopped" };
    });
    const user = userEvent.setup();
    render(<AccountPanel services={services} onDeviceChanged={vi.fn()} />);

    await user.click(await screen.findByRole("button", { name: "Sync now" }));

    expect(await screen.findByRole("button", { name: /keep my training/ })).toBeInTheDocument();
  });
});
