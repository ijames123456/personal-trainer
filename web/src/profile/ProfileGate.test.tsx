import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "../i18n/LanguageProvider";
import { LanguageToggle } from "../i18n/LanguageToggle";
import { ProfileGate } from "./ProfileGate";
import { CURRENT_YEAR, PROFILE, fakeStore, filledValues } from "./testData";

/**
 * @param store - the fake device.
 * @returns the rendered gate around a placeholder app.
 */
function renderGate(store: ReturnType<typeof fakeStore>) {
  return render(
    <ProfileGate store={store} currentYear={CURRENT_YEAR}>
      <p>the app</p>
    </ProfileGate>,
  );
}

/**
 * @param user - the fake user.
 * @returns when page 1 is filled in.
 */
async function fillBody(user: UserEvent) {
  await user.type(await screen.findByLabelText("Weight (kg)"), "70");
  await user.type(screen.getByLabelText("Height (cm)"), "170");
  await user.type(screen.getByLabelText("Birth year"), "1996");
  await user.selectOptions(screen.getByLabelText("Sex (for the formula only)"), "male");
  await user.selectOptions(screen.getByLabelText("Activity level"), "moderate");
  await user.selectOptions(screen.getByLabelText("Goal"), "maintain");
}

/**
 * @param user - the fake user.
 * @param name - the button's text.
 * @returns when it was clicked.
 */
async function press(user: UserEvent, name: string) {
  await user.click(await screen.findByRole("button", { name }));
}

afterEach(() => {
  vi.useRealTimers();
  // Also after a failed test: a saved language must not leak into the next one.
  localStorage.clear();
  document.documentElement.lang = "";
});

describe("ProfileGate", () => {
  it("goes from an empty device to a TDEE range without any request", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const store = fakeStore();
    const user = userEvent.setup();
    renderGate(store);

    await fillBody(user);
    expect(screen.queryByText("the app")).not.toBeInTheDocument();
    await press(user, "Next");
    await press(user, "Skip");
    await press(user, "Skip");

    // TDEE and target: equal for the "maintain" goal.
    expect(await screen.findAllByText("2,507 (2,129–2,914)")).toHaveLength(2);
    expect(screen.getByText("the app")).toBeInTheDocument();
    expect(store.saveProfile).toHaveBeenCalledWith({ ...PROFILE, savedAt: expect.any(Number) as number });

    await press(user, "Edit");
    await press(user, "Cancel");
    expect(store.discardDraft).toHaveBeenCalled();
    await press(user, "Delete my data");
    await press(user, "Delete my health data");
    expect(await screen.findByLabelText("Weight (kg)")).toHaveValue("");
    expect(store.deleteAll).toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("offers deletion after Not now even without a draft, since scans may exist", async () => {
    const user = userEvent.setup();
    renderGate(fakeStore());

    await press(user, "Not now");

    expect(await screen.findByRole("button", { name: "Delete my data" })).toBeInTheDocument();
  });

  it("stays on page 1 and saves nothing when a field is wrong", async () => {
    const store = fakeStore();
    const user = userEvent.setup();
    renderGate(store);

    await press(user, "Next");

    expect(screen.getByText("Step 1 of 3")).toBeInTheDocument();
    expect(screen.getAllByText("is required")).toHaveLength(6);
    expect(store.saveProfile).not.toHaveBeenCalled();
  });

  it("saves the draft only after a pause, and not after leaving", async () => {
    const store = fakeStore();
    const view = renderGate(store);
    const weight = await screen.findByLabelText("Weight (kg)");
    vi.useFakeTimers();

    fireEvent.change(weight, { target: { value: "70" } });
    act(() => {
      vi.advanceTimersByTime(399);
    });
    expect(store.saveDraft).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(store.saveDraft).toHaveBeenCalledTimes(1);

    fireEvent.change(weight, { target: { value: "71" } });
    view.unmount();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(store.saveDraft).toHaveBeenCalledTimes(1);
  });

  it("resumes a draft on its page with its values", async () => {
    const draft = { step: 2 as const, values: { ...filledValues(), sessionMinutes: "45" } };
    renderGate(fakeStore({ draft }));

    expect(await screen.findByText("Step 2 of 3")).toBeInTheDocument();
    expect(screen.getByLabelText("Minutes per session")).toHaveValue("45");
    // The focus effect can run just after the text appears.
    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
    });
  });

  it("starts with the summary when a profile is stored", async () => {
    renderGate(fakeStore({ profile: PROFILE }));
    expect(await screen.findByText("Your profile")).toBeInTheDocument();
  });

  it("reopens an unfinished edit with Cancel and without Not now", async () => {
    renderGate(fakeStore({ profile: PROFILE, draft: { step: 1, values: filledValues() } }));
    expect(await screen.findByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Not now" })).not.toBeInTheDocument();
  });

  it("does not write a resumed draft before any change", async () => {
    vi.useFakeTimers();
    const store = fakeStore({ draft: { step: 1, values: filledValues() } });
    render(
      <StrictMode>
        <ProfileGate store={store} currentYear={CURRENT_YEAR}>
          <p>the app</p>
        </ProfileGate>
      </StrictMode>,
    );
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(screen.getByLabelText("Weight (kg)")).toHaveValue("70");
    expect(store.saveDraft).not.toHaveBeenCalled();
  });

  it("keeps what is on screen when deleting from the form fails", async () => {
    const store = fakeStore();
    store.deleteAll.mockRejectedValue(new Error("busy"));
    const user = userEvent.setup();
    renderGate(store);

    await user.type(await screen.findByLabelText("Weight (kg)"), "70");
    await press(user, "Delete my data");
    await press(user, "Delete my health data");

    expect(await screen.findByText(/Could not delete/)).toBeInTheDocument();
    expect(screen.getByLabelText("Weight (kg)")).toHaveValue("70");
  });

  it("shows the profile and a note when saving it fails", async () => {
    const store = fakeStore({ draft: { step: 3, values: filledValues() } });
    store.saveProfile.mockRejectedValue(new Error("full"));
    const user = userEvent.setup();
    renderGate(store);

    await press(user, "Finish");

    expect(await screen.findByText("Could not save on this device.")).toBeInTheDocument();
    expect(screen.getByText("Your profile")).toBeInTheDocument();
  });

  it("says so when Not now cannot save, and can still delete", async () => {
    const store = fakeStore();
    store.saveDraft.mockRejectedValue(new Error("full"));
    const user = userEvent.setup();
    renderGate(store);

    await user.type(await screen.findByLabelText("Weight (kg)"), "70");
    await press(user, "Not now");
    expect(await screen.findByText("Could not save on this device.")).toBeInTheDocument();

    await press(user, "Delete my data");
    await press(user, "Delete my health data");
    expect(await screen.findByLabelText("Weight (kg)")).toHaveValue("");
  });

  it("keeps what was typed through Not now", async () => {
    const store = fakeStore();
    const user = userEvent.setup();
    renderGate(store);

    await user.type(await screen.findByLabelText("Weight (kg)"), "70");
    await press(user, "Not now");

    expect(await screen.findByText("the app")).toBeInTheDocument();
    expect(store.saveDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({ values: expect.objectContaining({ weightKg: "70" }) as unknown }),
    );
    await press(user, "Set up your profile");
    expect(screen.getByLabelText("Weight (kg)")).toHaveValue("70");
  });

  it("still lets the user onboard when storage cannot be read", async () => {
    const store = fakeStore();
    store.read.mockRejectedValue(new Error("no storage"));
    renderGate(store);
    expect(await screen.findByText(/This device cannot save/)).toBeInTheDocument();
    expect(screen.getByLabelText("Weight (kg)")).toBeInTheDocument();
  });

  it("says so when deleting fails", async () => {
    const store = fakeStore({ profile: PROFILE });
    store.deleteAll.mockRejectedValue(new Error("busy"));
    const user = userEvent.setup();
    renderGate(store);

    await press(user, "Delete my data");
    await press(user, "Delete my health data");

    expect(await screen.findByText(/Could not delete/)).toBeInTheDocument();
    expect(screen.getByText("Your profile")).toBeInTheDocument();
  });

  it("switches to Thai without losing what was typed", async () => {
    const user = userEvent.setup();
    render(
      <LanguageProvider>
        <LanguageToggle />
        <ProfileGate store={fakeStore()} currentYear={CURRENT_YEAR}>
          <p>the app</p>
        </ProfileGate>
      </LanguageProvider>,
    );

    await user.type(await screen.findByLabelText("Weight (kg)"), "7");
    await press(user, "Next");
    await press(user, "ไทย");

    expect(screen.getByLabelText("น้ำหนัก (กก.)")).toHaveValue("7");
    expect(screen.getByText("ต้องอยู่ระหว่าง 30 ถึง 300")).toBeInTheDocument();
    expect(screen.getByText("ขั้นที่ 1 จาก 3")).toBeInTheDocument();
  });

  it("asks for an update when the profile is out of range this year", async () => {
    renderGate(fakeStore({ profile: { ...PROFILE, body: { ...PROFILE.body, birthYear: 1925 } } }));
    expect(await screen.findByText("Please update: birth year.")).toBeInTheDocument();
  });
});
