import { useEffect, useRef, useState } from "react";
import { ExercisesPage } from "./exercises/ExercisesPage";
import { useI18n } from "./i18n/context";
import type { MessageKey } from "./i18n/messages";
import { InBodyImport } from "./inbody/InBodyImport";
import { secondaryButton } from "./ui/classes";
import { ProgramPage } from "./workouts/ProgramPage";
import type { Program } from "./workouts/types";
import { WorkoutPage } from "./workouts/WorkoutPage";

type Opened = "inbody" | "workout" | "programs";
type Screen = { kind: "main" } | { kind: "inbody" } | { kind: "programs" } | { kind: "workout"; startWith?: Program };

const NAV: readonly (readonly [Opened, MessageKey])[] = [
  ["workout", "nav.workout"],
  ["programs", "nav.programs"],
  ["inbody", "nav.inbody"],
];

interface Props {
  /** A workout was finished, or a program saved or deleted. */
  onTrainingSaved?: () => void;
  /** A new number means a sync changed the programs. */
  trainingVersion?: number;
}

/**
 * Switches between the screens. There is no router yet, so there is no URL and
 * the browser's Back button does not return from a screen.
 * @param props - see Props.
 * @returns the main screen or the open one.
 */
export function Screens({ onTrainingSaved, trainingVersion }: Readonly<Props>) {
  const { t } = useI18n();
  const [screen, setScreen] = useState<Screen>({ kind: "main" });
  const buttons = useRef(new Map<Opened, HTMLButtonElement>());
  const left = useRef<Opened>(undefined);

  // Back removes the focused button: return the focus to where the user left.
  useEffect(() => {
    if (screen.kind !== "main") {
      left.current = screen.kind;
      return;
    }
    if (left.current !== undefined) buttons.current.get(left.current)?.focus();
  }, [screen]);

  /** Returns to the main screen. */
  function back() {
    setScreen({ kind: "main" });
  }

  if (screen.kind === "inbody") return <InBodyImport onBack={back} />;
  if (screen.kind === "workout") return <WorkoutPage onBack={back} startWith={screen.startWith} onFinished={onTrainingSaved} />;
  if (screen.kind === "programs") {
    return (
      <ProgramPage
        onBack={back}
        onChanged={onTrainingSaved}
        version={trainingVersion}
        onStart={(startWith) => {
          setScreen({ kind: "workout", startWith });
        }}
      />
    );
  }
  return (
    <>
      <nav className="mx-auto flex max-w-md flex-col gap-2 px-4 pt-4">
        {NAV.map(([kind, key]) => (
          <button
            key={kind}
            type="button"
            ref={(element) => {
              if (element) buttons.current.set(kind, element);
            }}
            className={secondaryButton}
            onClick={() => {
              setScreen({ kind });
            }}
          >
            {t(key)}
          </button>
        ))}
      </nav>
      <ExercisesPage />
    </>
  );
}
