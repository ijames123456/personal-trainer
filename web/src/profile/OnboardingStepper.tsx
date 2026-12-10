import { useEffect, useReducer, useRef, useState, type SubmitEvent } from "react";
import { useI18n } from "../i18n/context";
import type { MessageKey } from "../i18n/messages";
import { card, errorText, primaryButton, secondaryButton } from "../ui/classes";
import { BodyPage } from "./BodyPage";
import { DeleteData } from "./DeleteData";
import { ExtrasPage } from "./ExtrasPage";
import { toProfile } from "./parse";
import { clearPage, initOnboarding, onboardingReducer, type OnboardingAction, type OnboardingState } from "./reducer";
import { TrainingPage } from "./TrainingPage";
import type { Draft, DraftValues, SavedProfile, Step } from "./types";

const TITLE_KEYS: Readonly<Record<Step, MessageKey>> = {
  1: "onboarding.title1",
  2: "onboarding.title2",
  3: "onboarding.title3",
};

/** Wait this long after the last change before writing the draft. */
const DRAFT_SAVE_DELAY_MS = 400;

const FILLED_BAR = "h-1.5 flex-1 rounded-full bg-accent";
const EMPTY_BAR = "h-1.5 flex-1 rounded-full bg-line";

interface Props {
  initialDraft: Draft | undefined;
  currentYear: number;
  /** A problem to tell the user about, such as storage that cannot be read. */
  note: MessageKey | undefined;
  /** Must keep the same identity between renders: the autosave depends on it. */
  onSaveDraft: (draft: Draft) => Promise<void>;
  onFinish: (profile: SavedProfile) => void;
  /** Set only while editing a saved profile. */
  onCancel: (() => void) | undefined;
  /** Set only before the first profile exists. */
  onNotNow: ((draft: Draft | undefined) => void) | undefined;
  /** Gets what is on screen, to restore it when deleting fails. */
  onDelete: (current: Draft | undefined) => void;
}

/**
 * @param state - the stepper state.
 * @param dispatch - sends an action to the reducer.
 * @returns the fields of the current page.
 */
function currentPage(state: OnboardingState, dispatch: (action: OnboardingAction) => void) {
  const { values, errors } = state;
  switch (state.step) {
    case 1:
      return (
        <BodyPage
          values={values}
          errors={errors}
          onEdit={(change) => {
            dispatch({ type: "edit", change });
          }}
        />
      );
    case 2:
      return (
        <TrainingPage
          values={values}
          onEdit={(change) => {
            dispatch({ type: "edit", change });
          }}
          onToggle={(value) => {
            dispatch({ type: "toggleEquipment", value });
          }}
        />
      );
    case 3:
      return (
        <ExtrasPage
          values={values}
          errors={errors}
          onEdit={(change) => {
            dispatch({ type: "edit", change });
          }}
          onToggle={(value) => {
            dispatch({ type: "toggleInjury", value });
          }}
        />
      );
  }
}

/**
 * Progress bar of the three pages. Hidden from screen readers: the "Step n of 3"
 * text below it says the same.
 * @param props - step is the current page.
 * @returns the three segments.
 */
function StepBars({ step }: Readonly<{ step: Step }>) {
  return (
    <div aria-hidden="true" className="flex gap-2">
      {([1, 2, 3] as const).map((part) => (
        <span key={part} className={part <= step ? FILLED_BAR : EMPTY_BAR} />
      ))}
    </div>
  );
}

/**
 * The three-page onboarding form. It saves a draft as the user types and
 * reports a finished profile; it never stores the profile itself.
 * @param props - see Props.
 * @returns the form.
 */
export function OnboardingStepper(props: Readonly<Props>) {
  const { initialDraft, currentYear, onSaveDraft, onFinish, onNotNow } = props;
  const [state, dispatch] = useReducer(onboardingReducer, { draft: initialDraft, currentYear }, initOnboarding);
  const { t } = useI18n();
  const [saveFailed, setSaveFailed] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { step, values, dirty } = state;

  // Screen readers and keyboards start at the top of the new page.
  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  // Debounce: every change restarts the timer. The cleanup also runs on
  // unmount, so a finished or deleted onboarding is not written back.
  useEffect(() => {
    if (!dirty) return undefined;
    const timer = setTimeout(() => {
      onSaveDraft({ step, values }).then(
        () => {
          setSaveFailed(false);
        },
        () => {
          setSaveFailed(true);
        },
      );
    }, DRAFT_SAVE_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [dirty, step, values, onSaveDraft]);

  /**
   * Reports the profile, or goes to the first page that still has errors.
   * @param finalValues - the values to turn into a profile.
   */
  function finish(finalValues: DraftValues) {
    const result = toProfile(finalValues, currentYear, Date.now());
    if (result.ok) {
      onFinish(result.profile);
      return;
    }
    dispatch({ type: "reject", step: result.step, errors: result.errors });
  }

  /**
   * Enter and the main button: next page, or finish on the last one.
   * @param event - the submit event of the form.
   */
  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 3) {
      finish(values);
      return;
    }
    dispatch({ type: "next" });
  }

  /** Leaves out the answers of an optional page. */
  function handleSkip() {
    if (step === 3) {
      finish(clearPage(values, step));
      return;
    }
    dispatch({ type: "skip" });
  }

  // What would be lost if this form went away now.
  const current = dirty ? { step, values } : initialDraft;

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-4">
      <StepBars step={step} />
      <p className="text-sm text-muted">{t("onboarding.step", { step })}</p>
      <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-bold">
        {t(TITLE_KEYS[step])}
      </h1>
      {props.note !== undefined && <output className={errorText}>{t(props.note)}</output>}
      <form onSubmit={handleSubmit} noValidate className={`${card} flex flex-col gap-3`}>
        {currentPage(state, dispatch)}
        <button type="submit" className={primaryButton}>
          {t(step === 3 ? "onboarding.finish" : "onboarding.next")}
        </button>
        {step > 1 && (
          <button type="button" className={secondaryButton} onClick={handleSkip}>
            {t("onboarding.skip")}
          </button>
        )}
        {step > 1 && (
          <button
            type="button"
            className={secondaryButton}
            onClick={() => {
              dispatch({ type: "back" });
            }}
          >
            {t("onboarding.back")}
          </button>
        )}
      </form>
      {saveFailed && <output className={errorText}>{t("onboarding.draftFailed")}</output>}
      {props.onCancel !== undefined && (
        <button type="button" className={secondaryButton} onClick={props.onCancel}>
          {t("onboarding.cancel")}
        </button>
      )}
      {onNotNow !== undefined && (
        <button
          type="button"
          className={secondaryButton}
          onClick={() => {
            // Leaving cancels the pending autosave, so hand the draft over.
            onNotNow(current);
          }}
        >
          {t("onboarding.notNow")}
        </button>
      )}
      {current !== undefined && (
        <DeleteData
          onDelete={() => {
            props.onDelete(current);
          }}
        />
      )}
    </main>
  );
}
