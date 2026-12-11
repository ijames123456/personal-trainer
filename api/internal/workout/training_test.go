package workout_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"personaltrainer/api/internal/workout"
	"personaltrainer/api/internal/workout/repotest"
)

const (
	trainingID = "w_00000000000000000000000000000001"
	planID     = "p_00000000000000000000000000000001"
)

// testNow is the fixed clock; the synthetic records are saved long before it.
var testNow = time.UnixMilli(1_000_000_000)

// newTraining returns a service on an empty memory repository with a fixed clock.
func newTraining() *workout.TrainingService {
	return workout.NewTrainingService(workout.NewMemoryTrainingRepository(), func() time.Time { return testNow })
}

// TestMemoryTrainingContract runs the shared contract against the memory store.
func TestMemoryTrainingContract(t *testing.T) {
	repotest.RunTraining(t, func(*testing.T) workout.TrainingRepository {
		return workout.NewMemoryTrainingRepository()
	})
}

// wantField fails t unless err is a *workout.ValidationError about field, or
// nil when field is empty.
func wantField(t *testing.T, err error, field string) {
	t.Helper()
	var v *workout.ValidationError
	got := ""
	if errors.As(err, &v) {
		got = v.Field
	}
	if got != field || (field == "") != (err == nil) {
		t.Fatalf("want field %q, got %q (%v)", field, got, err)
	}
}

// TestWorkoutValidate breaks one rule at a time of a valid workout.
func TestWorkoutValidate(t *testing.T) {
	limit := testNow.Add(workout.MaxClockSkew).UnixMilli()
	tests := []struct {
		name  string
		edit  func(w *workout.Workout)
		field string
	}{
		{"valid", func(*workout.Workout) {}, ""},
		{"bodyweight", func(w *workout.Workout) { w.Entries[0].Sets[0].WeightKg = 0 }, ""},
		{"heaviest", func(w *workout.Workout) { w.Entries[0].Sets[0].WeightKg = 500 }, ""},
		{"at the skew limit", func(w *workout.Workout) { w.FinishedAt = limit }, ""},
		{"past the skew limit", func(w *workout.Workout) { w.FinishedAt = limit + 1 }, "finished_at"},
		{"bad id", func(w *workout.Workout) { w.ID = "w_x" }, "id"},
		{"program id prefix", func(w *workout.Workout) { w.ID = planID }, "id"},
		{"zero start", func(w *workout.Workout) { w.StartedAt = 0 }, "started_at"},
		{"finish before start", func(w *workout.Workout) { w.FinishedAt = w.StartedAt - 1 }, "finished_at"},
		{"program name alone", func(w *workout.Workout) { w.ProgramName = "Push" }, "program_id"},
		{"no entries", func(w *workout.Workout) { w.Entries = nil }, "entries"},
		{"31 entries", func(w *workout.Workout) { w.Entries = make([]workout.Entry, 31) }, "entries"},
		{"bad key", func(w *workout.Workout) { w.Entries[0].Key = "1" }, "entries[0].key"},
		{"repeated key", func(w *workout.Workout) { w.Entries = append(w.Entries, w.Entries[0]) }, "entries[1].key"},
		{"bad exercise id", func(w *workout.Workout) { w.Entries[0].ExerciseID = "e_x" }, "entries[0].exercise_id"},
		{"untrimmed name", func(w *workout.Workout) { w.Entries[0].ExerciseName = "Squat " }, "entries[0].exercise_name"},
		{"blank name", func(w *workout.Workout) { w.Entries[0].ExerciseName = "" }, "entries[0].exercise_name"},
		{"bad target", func(w *workout.Workout) { w.Entries[0].Target.RepsMin = 13 }, "entries[0].target.reps_max"},
		{"no sets", func(w *workout.Workout) { w.Entries[0].Sets = nil }, "entries[0].sets"},
		{"21 sets", func(w *workout.Workout) { w.Entries[0].Sets = make([]workout.Set, 21) }, "entries[0].sets"},
		{"zero reps", func(w *workout.Workout) { w.Entries[0].Sets[0].Reps = 0 }, "entries[0].sets[0].reps"},
		{"101 reps", func(w *workout.Workout) { w.Entries[0].Sets[0].Reps = 101 }, "entries[0].sets[0].reps"},
		{"odd weight step", func(w *workout.Workout) { w.Entries[0].Sets[0].WeightKg = 1.1 }, "entries[0].sets[0].weight_kg"},
		{"negative weight", func(w *workout.Workout) { w.Entries[0].Sets[0].WeightKg = -0.25 }, "entries[0].sets[0].weight_kg"},
		{"too heavy", func(w *workout.Workout) { w.Entries[0].Sets[0].WeightKg = 500.25 }, "entries[0].sets[0].weight_kg"},
		{"zero logged time", func(w *workout.Workout) { w.Entries[0].Sets[0].LoggedAt = 0 }, "entries[0].sets[0].logged_at"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			w := repotest.NewWorkout(trainingID, 8)
			tt.edit(&w)
			wantField(t, w.Validate(testNow), tt.field)
		})
	}
}

// TestProgramValidate checks the program rules and what a tombstone may omit.
func TestProgramValidate(t *testing.T) {
	tests := []struct {
		name  string
		edit  func(p *workout.Program)
		field string
	}{
		{"valid", func(*workout.Program) {}, ""},
		{"tombstone", func(p *workout.Program) { *p = workout.Program{ID: planID, UpdatedAt: 1, Deleted: true} }, ""},
		{"bad id", func(p *workout.Program) { p.ID = trainingID }, "id"},
		{"no time", func(p *workout.Program) { p.UpdatedAt = 0 }, "updated_at"},
		{"blank name", func(p *workout.Program) { p.Name = "" }, "name"},
		{"no items", func(p *workout.Program) { p.Items = nil }, "items"},
		{"31 items", func(p *workout.Program) { p.Items = make([]workout.PlannedExercise, 31) }, "items"},
		{"bad target", func(p *workout.Program) { p.Items[0].Target.Sets = 11 }, "items[0].target.sets"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			p := repotest.NewProgram(planID, "Push", 10)
			tt.edit(&p)
			wantField(t, p.Validate(testNow), tt.field)
		})
	}
}

// TestUpload checks one result per workout and that a bad one does not block others.
func TestUpload(t *testing.T) {
	s := newTraining()
	ctx := context.Background()
	bad := repotest.NewWorkout("secret", 8)
	good := repotest.NewWorkout(trainingID, 8)
	results, err := s.Upload(ctx, repotest.UserA, []workout.Workout{bad, good, good, repotest.NewWorkout(trainingID, 9)})
	if err != nil {
		t.Fatal(err)
	}
	want := []workout.UploadStatus{workout.StatusInvalid, workout.StatusCreated, workout.StatusExists, workout.StatusConflict}
	for i, res := range results {
		if res.Status != want[i] {
			t.Fatalf("result %d: want %s, got %s", i, want[i], res.Status)
		}
	}
	if results[0].ID != "" || results[0].Err == nil || results[1].Err != nil {
		t.Fatalf("unexpected results %+v", results)
	}
	_, err = s.Upload(ctx, repotest.UserA, make([]workout.Workout, workout.MaxBatch+1))
	wantField(t, err, "items")
}

// TestWorkoutsChecksIDs checks the limit and the shape of requested IDs.
func TestWorkoutsChecksIDs(t *testing.T) {
	s := newTraining()
	_, err := s.Workouts(context.Background(), repotest.UserA, make([]string, workout.MaxBatch+1))
	wantField(t, err, "id")
	_, err = s.Workouts(context.Background(), repotest.UserA, []string{"x"})
	wantField(t, err, "id")
}

// TestSaveProgramStripsTombstone checks that a deleted program keeps no content.
func TestSaveProgramStripsTombstone(t *testing.T) {
	p := repotest.NewProgram(planID, "Push", 10)
	p.Deleted = true
	got, err := newTraining().SaveProgram(context.Background(), repotest.UserA, p)
	if err != nil || got.Name != "" || got.Items != nil || !got.Deleted {
		t.Fatalf("want a bare tombstone, got %+v %v", got, err)
	}
}

// TestAddWithID checks that a repeated request is harmless and that another
// content under the same ID is refused, so nobody can rename a shared exercise.
func TestAddWithID(t *testing.T) {
	s := workout.NewService(workout.NewMemoryRepository())
	ctx := context.Background()
	const id = "e_00000000000000000000000000000001"
	_, created, err := s.AddWithID(ctx, id, " Squat ", workout.Legs)
	if err != nil || !created {
		t.Fatalf("first: %v %v", created, err)
	}
	e, created, err := s.AddWithID(ctx, id, "Squat", workout.Legs)
	if err != nil || created || e.Name != "Squat" {
		t.Fatalf("repeat: %+v %v %v", e, created, err)
	}
	if _, _, err = s.AddWithID(ctx, id, "Renamed", workout.Legs); !errors.Is(err, workout.ErrConflict) {
		t.Fatalf("want ErrConflict, got %v", err)
	}
	stored, err := s.Get(ctx, id)
	if err != nil || stored.Name != "Squat" {
		t.Fatalf("stored exercise changed: %+v %v", stored, err)
	}
	_, _, err = s.AddWithID(ctx, "e_x", "Squat", workout.Legs)
	wantField(t, err, "id")
}
