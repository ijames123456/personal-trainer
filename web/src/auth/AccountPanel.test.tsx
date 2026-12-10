import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ApiResult } from "../exercises/types";
import { PROFILE, fakeStore } from "../profile/testData";
import type { OwnerStore } from "../sync/owner";
import type { ProfileApi, RemoteProfile } from "../sync/profileApi";
import { AccountPanel } from "./AccountPanel";
import type { AuthApi, User } from "./api";

const ANN: User = { id: "u_ann", username: "ann" };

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
    owner: {
      read: vi.fn<OwnerStore["read"]>(() => Promise.resolve(owner)),
      write: vi.fn<OwnerStore["write"]>(() => Promise.resolve()),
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
    expect(services.owner.write).toHaveBeenCalledWith("u_ann");
    expect(services.api.put).toHaveBeenCalledOnce();
  });

  it("never offers to upload another account's data", async () => {
    const services = fakeServices(SIGNED_IN, "u_bob");
    render(<AccountPanel services={services} onDeviceChanged={vi.fn()} />);

    expect(await screen.findByText(/belongs to another account/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /keep my profile|Sync/ })).not.toBeInTheDocument();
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
});
