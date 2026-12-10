import { render, screen } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { IDBFactory } from "fake-indexeddb";
import type { Exercise } from "../exercises/types";
import { Screens } from "../Screens";
import { ProgramPage } from "./ProgramPage";
import { indexedDbWorkoutStore, type WorkoutStore } from "./store";
import { WorkoutPage } from "./WorkoutPage";

const EXERCISES: Exercise[] = [
  { id: "e_1", name: "Squat", group: "legs" },
  { id: "e_2", name: "Bench press", group: "chest" },
];
const noop = () => undefined;

/**
 * @param store - the fake device.
 * @returns the rendered workout screen.
 */
function renderWorkout(store: WorkoutStore) {
  return render(<WorkoutPage onBack={noop} store={store} loadExercises={() => Promise.resolve(EXERCISES)} />);
}

/**
 * @param user - the fake user.
 * @param name - the button's text.
 * @returns when it was clicked.
 */
async function press(user: UserEvent, name: string) {
  await user.click(await screen.findByRole("button", { name }));
}

/**
 * @param user - the fake user.
 * @param exerciseId - what to pick.
 * @returns when the exercise is in the workout.
 */
async function pick(user: UserEvent, exerciseId: string) {
  await user.selectOptions(await screen.findByLabelText("Exercise"), exerciseId);
  await press(user, "Add exercise");
}

describe("WorkoutPage", () => {
  it("logs a set, survives a remount and finishes", async () => {
    const store = indexedDbWorkoutStore(new IDBFactory());
    const user = userEvent.setup();
    const first = renderWorkout(store);

    await press(user, "Start empty workout");
    await pick(user, "e_1");
    expect(screen.getByRole("button", { name: "Finish workout" })).toBeDisabled();
    await user.type(screen.getByLabelText("Reps"), "8");
    await user.type(screen.getByLabelText("Weight (kg)"), "62,5");
    await press(user, "Add set");
    expect(screen.getByText("1. 8 × 62.5 kg")).toBeInTheDocument();
    expect(screen.getByLabelText("Reps")).toHaveFocus();
    first.unmount();

    renderWorkout(store);
    expect(await screen.findByText("1. 8 × 62.5 kg")).toBeInTheDocument();
    expect(screen.getByLabelText("Reps")).toHaveValue("8");
    await press(user, "Finish workout");
    expect(await screen.findByText(/exercises 1, sets 1/)).toBeInTheDocument();

    // The Exercise: the next workout shows what was done last time.
    await press(user, "Start empty workout");
    await pick(user, "e_1");
    expect(await screen.findByText("Last time: 8 × 62.5 kg")).toBeInTheDocument();
  });

  it("shows an error and logs nothing for bad input", async () => {
    const user = userEvent.setup();
    renderWorkout(indexedDbWorkoutStore(new IDBFactory()));
    await press(user, "Start empty workout");
    await pick(user, "e_1");
    await user.type(screen.getByLabelText("Reps"), "0");
    await press(user, "Add set");
    expect(screen.getByLabelText("Reps")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Weight (kg)")).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });

  it("discards only after the second tap", async () => {
    const store = indexedDbWorkoutStore(new IDBFactory());
    const user = userEvent.setup();
    renderWorkout(store);
    await press(user, "Start empty workout");
    await press(user, "Discard workout");
    expect(await store.recent(5)).toHaveLength(1);
    await press(user, "Delete this workout");
    expect(await screen.findByText("No finished workouts yet.")).toBeInTheDocument();
    expect(await store.recent(5)).toEqual([]);
  });

  it("keeps the focus when a control removes itself", async () => {
    const user = userEvent.setup();
    renderWorkout(indexedDbWorkoutStore(new IDBFactory()));
    await press(user, "Start empty workout");
    await pick(user, "e_1");
    await user.type(screen.getByLabelText("Reps"), "8");
    await user.type(screen.getByLabelText("Weight (kg)"), "20");
    await press(user, "Add set");
    await press(user, "Remove last set");
    expect(screen.getByRole("heading", { name: "Squat" })).toHaveFocus();

    await press(user, "Discard workout");
    expect(screen.getByRole("button", { name: "Keep" })).toHaveFocus();
    await press(user, "Keep");
    expect(screen.getByRole("button", { name: "Discard workout" })).toHaveFocus();
  });

  it("says a program was refused only when it was", async () => {
    const store = indexedDbWorkoutStore(new IDBFactory());
    const user = userEvent.setup();
    const target = { sets: 3, repsMin: 8, repsMax: 12 };
    const items = [{ key: "k_1", exerciseId: "e_1", exerciseName: "Squat", target }];
    const program = { id: "p_1", name: "A", updatedAt: 1, items };
    const page = () => (
      <WorkoutPage
        onBack={noop}
        startWith={program}
        store={store}
        loadExercises={() => Promise.resolve(EXERCISES)}
      />
    );
    const started = render(page());
    await press(user, "Discard workout");
    await press(user, "Delete this workout");
    await press(user, "Start empty workout");
    expect(screen.queryByText(/before starting a program/)).not.toBeInTheDocument();
    started.unmount();

    render(page());
    expect(await screen.findByText(/before starting a program/)).toBeInTheDocument();
    await press(user, "Discard workout");
    await press(user, "Delete this workout");
    expect(screen.queryByText(/before starting a program/)).not.toBeInTheDocument();
  });

  it("says why there is nothing to pick", async () => {
    const user = userEvent.setup();
    render(
      <WorkoutPage
        onBack={noop}
        store={indexedDbWorkoutStore(new IDBFactory())}
        loadExercises={() => Promise.resolve([])}
      />,
    );
    await press(user, "Start empty workout");
    expect(screen.getByText(/No exercises saved on this device/)).toBeInTheDocument();
  });
});

describe("Screens navigation", () => {
  it.each([
    ["Workout", "Workout"],
    ["Programs", "Programs"],
  ])("returns the focus to the %s button", async (button, heading) => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    const user = userEvent.setup();
    render(<Screens />);

    await press(user, button);
    expect(screen.getByRole("heading", { name: heading, level: 2 })).toHaveFocus();
    await press(user, "Back");

    expect(screen.getByRole("button", { name: button })).toHaveFocus();
  });
});

describe("ProgramPage", () => {
  it("stores one program for a double tap on Save", async () => {
    const store = indexedDbWorkoutStore(new IDBFactory());
    const user = userEvent.setup();
    render(
      <ProgramPage onBack={noop} onStart={noop} store={store} loadExercises={() => Promise.resolve(EXERCISES)} />,
    );
    await press(user, "New program");
    await user.type(screen.getByLabelText("Program name"), "Day A");
    await pick(user, "e_1");
    await user.dblClick(screen.getByRole("button", { name: "Save program" }));
    await screen.findByRole("button", { name: "New program" });
    expect(await store.programs()).toHaveLength(1);
  });

  it("creates a program and starts a workout from it", async () => {
    const store = indexedDbWorkoutStore(new IDBFactory());
    const user = userEvent.setup();
    const onStart = vi.fn();
    const page = render(
      <ProgramPage onBack={noop} onStart={onStart} store={store} loadExercises={() => Promise.resolve(EXERCISES)} />,
    );

    await press(user, "New program");
    await press(user, "Save program");
    expect(screen.getByText("Add at least one exercise.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Program name"), "Day A");
    await pick(user, "e_1");
    await pick(user, "e_2");
    await press(user, "Move Bench press up");
    await press(user, "Save program");
    await press(user, "Start workout");

    const [program] = await store.programs();
    expect(program?.items.map((item) => item.exerciseName)).toEqual(["Bench press", "Squat"]);
    expect(onStart).toHaveBeenCalledWith(program);
    page.unmount();

    render(
      <WorkoutPage
        onBack={noop}
        startWith={program}
        store={store}
        loadExercises={() => Promise.resolve(EXERCISES)}
      />,
    );
    expect(await screen.findByRole("heading", { name: "Bench press" })).toBeInTheDocument();
    expect(screen.getAllByText("Target: sets 3, reps 8–12")).toHaveLength(2);
    expect(await store.recent(5)).toHaveLength(1);
  });
});
