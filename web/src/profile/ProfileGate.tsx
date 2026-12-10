import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useI18n } from "../i18n/context";
import type { MessageKey } from "../i18n/messages";
import { card, errorText, primaryButton } from "../ui/classes";
import { DeleteData } from "./DeleteData";
import { OnboardingStepper } from "./OnboardingStepper";
import { valuesFromProfile } from "./parse";
import { ProfileSummary } from "./ProfileSummary";
import { indexedDbProfileStore, type ProfileStore, type Stored } from "./store";
import type { Draft, SavedProfile } from "./types";

const CANNOT_READ: MessageKey = "profile.cannotRead";
const CANNOT_SAVE: MessageKey = "profile.cannotSave";
const CANNOT_DISCARD: MessageKey = "profile.cannotDiscard";
const CANNOT_DELETE: MessageKey = "profile.cannotDelete";

/** Which screen is shown. */
type Mode =
  | { kind: "loading" }
  | { kind: "onboarding"; draft: Draft | undefined; previous: SavedProfile | undefined; note?: MessageKey }
  | { kind: "ready"; profile: SavedProfile; note?: MessageKey }
  | { kind: "skipped"; draft: Draft | undefined; note?: MessageKey };

/** A screen the user can delete from. */
type Shown = Exclude<Mode, { kind: "loading" }>;

/**
 * @param stored - what the device holds.
 * @returns the screen to start with: an unfinished draft wins over a profile.
 */
function firstMode({ draft, profile }: Stored): Mode {
  if (draft === undefined && profile !== undefined) return { kind: "ready", profile };
  return { kind: "onboarding", draft, previous: profile };
}

interface Props {
  children: ReactNode;
  /** Replaced in tests. */
  store?: ProfileStore;
  currentYear?: number;
  /** Called after a profile was stored, so the account can take a copy. */
  onSaved?: () => void;
  /** Called after all data was deleted, so the account can sign out. */
  onDeleted?: () => void;
}

/**
 * Owns which screen is shown and the saved profile. The app behind it is
 * hidden while the onboarding is open.
 * @param props - see Props.
 * @returns the stepper, or the profile card above the app.
 */
export function ProfileGate(props: Readonly<Props>) {
  const { t } = useI18n();
  const [store] = useState(() => props.store ?? indexedDbProfileStore(indexedDB));
  const [currentYear] = useState(() => props.currentYear ?? new Date().getFullYear());
  const [mode, setMode] = useState<Mode>({ kind: "loading" });
  const saveDraft = useCallback((draft: Draft) => store.saveDraft(draft), [store]);

  // Load before the stepper mounts, so its empty state cannot overwrite a draft.
  useEffect(() => {
    let ignore = false;
    store.read().then(
      (stored) => {
        if (!ignore) setMode(firstMode(stored));
      },
      () => {
        if (!ignore) setMode({ kind: "onboarding", draft: undefined, previous: undefined, note: CANNOT_READ });
      },
    );
    return () => {
      ignore = true;
    };
  }, [store]);

  /**
   * Shows "loading" first, which unmounts the stepper and so cancels its
   * autosave, then runs the storage work and shows the outcome.
   * @param work - the storage work.
   * @param done - the screen after success.
   * @param failed - the screen after failure.
   */
  function run(work: () => Promise<void>, done: Mode, failed: Mode) {
    setMode({ kind: "loading" });
    work().then(
      () => {
        setMode(done);
      },
      () => {
        setMode(failed);
      },
    );
  }

  /**
   * @param profile - the finished profile.
   */
  function handleFinish(profile: SavedProfile) {
    const ready: Mode = { kind: "ready", profile };
    const save = async () => {
      await store.saveProfile(profile);
      props.onSaved?.();
    };
    run(save, ready, { ...ready, note: CANNOT_SAVE });
  }

  /**
   * @param previous - the profile to go back to.
   */
  function handleCancel(previous: SavedProfile) {
    const ready: Mode = { kind: "ready", profile: previous };
    run(() => store.discardDraft(), ready, { ...ready, note: CANNOT_DISCARD });
  }

  /**
   * @param draft - what was typed so far, if anything.
   */
  function handleNotNow(draft: Draft | undefined) {
    const skipped: Mode = { kind: "skipped", draft };
    if (draft === undefined) {
      setMode(skipped);
      return;
    }
    run(() => store.saveDraft(draft), skipped, { ...skipped, note: CANNOT_SAVE });
  }

  /**
   * Removes everything, and says so when that did not work.
   * @param before - the screen to return to on failure.
   */
  function handleDelete(before: Shown) {
    const fresh: Mode = { kind: "onboarding", draft: undefined, previous: undefined };
    const remove = async () => {
      await store.deleteAll();
      props.onDeleted?.();
    };
    run(remove, fresh, { ...before, note: CANNOT_DELETE });
  }

  if (mode.kind === "loading") return null;

  if (mode.kind === "onboarding") {
    const { previous } = mode;
    return (
      <OnboardingStepper
        initialDraft={mode.draft}
        currentYear={currentYear}
        note={mode.note}
        onSaveDraft={saveDraft}
        onFinish={handleFinish}
        onCancel={
          previous === undefined
            ? undefined
            : () => {
                handleCancel(previous);
              }
        }
        onNotNow={previous === undefined ? handleNotNow : undefined}
        onDelete={(current) => {
          // On failure the stepper mounts again, so give it what is on screen now.
          handleDelete({ ...mode, draft: current });
        }}
      />
    );
  }

  return (
    <>
      <div className="mx-auto max-w-md px-4 pt-4">
        {mode.kind === "ready" ? (
          <ProfileSummary
            profile={mode.profile}
            currentYear={currentYear}
            note={mode.note}
            onEdit={() => {
              const draft: Draft = { step: 1, values: valuesFromProfile(mode.profile) };
              setMode({ kind: "onboarding", draft, previous: mode.profile });
            }}
            onDelete={() => {
              handleDelete(mode);
            }}
          />
        ) : (
          <section className={card}>
            {mode.note !== undefined && (
              <div className="mb-2">
                <output className={errorText}>{t(mode.note)}</output>
              </div>
            )}
            <button
              type="button"
              className={primaryButton}
              onClick={() => {
                setMode({ kind: "onboarding", draft: mode.draft, previous: undefined });
              }}
            >
              {t("onboarding.setUp")}
            </button>
            {/* Always shown: imported scans can exist without a draft or a profile. */}
            <div className="mt-3">
              <DeleteData
                onDelete={() => {
                  handleDelete(mode);
                }}
              />
            </div>
          </section>
        )}
      </div>
      {props.children}
    </>
  );
}
