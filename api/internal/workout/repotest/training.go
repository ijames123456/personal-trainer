package repotest

import (
	"context"
	"errors"
	"reflect"
	"testing"

	"personaltrainer/api/internal/workout"
)

// The two owners of the training contract. A database with a foreign key must
// create them before the repository is used.
const (
	UserA = "u_000000000000000000000000000000aa"
	UserB = "u_000000000000000000000000000000bb"
)

// Synthetic IDs that pass the database CHECKs.
const (
	workout1 = "w_00000000000000000000000000000001"
	workout2 = "w_00000000000000000000000000000002"
	program1 = "p_00000000000000000000000000000001"
	key1     = "k_00000000000000000000000000000001"
)

// NewWorkout returns a valid synthetic workout with the given id and reps.
func NewWorkout(id string, reps int) workout.Workout {
	return workout.Workout{
		ID: id, StartedAt: 1000, FinishedAt: 2000,
		Entries: []workout.Entry{{
			Key: key1, ExerciseID: id1, ExerciseName: "Squat",
			Target: &workout.Target{Sets: 3, RepsMin: 8, RepsMax: 12},
			Sets:   []workout.Set{{Reps: reps, WeightKg: 62.25, LoggedAt: 1500}},
		}},
	}
}

// NewProgram returns a valid synthetic program with the given id, name and time.
func NewProgram(id, name string, updatedAt int64) workout.Program {
	return workout.Program{
		ID: id, Name: name, UpdatedAt: updatedAt,
		Items: []workout.PlannedExercise{{
			Key: key1, ExerciseID: id1, ExerciseName: "Squat",
			Target: workout.Target{Sets: 3, RepsMin: 8, RepsMax: 12},
		}},
	}
}

// RunTraining runs the contract against repositories made by newRepo.
// newRepo must return an EMPTY repository that accepts UserA and UserB.
func RunTraining(t *testing.T, newRepo func(t *testing.T) workout.TrainingRepository) {
	t.Helper()
	cases := map[string]func(t *testing.T, repo workout.TrainingRepository){
		"create never overwrites":    createNeverOverwrites,
		"users are separate":         usersAreSeparate,
		"newer program wins":         newerProgramWins,
		"delete removes own data":    deleteRemovesOwnData,
		"empty lists are not nil":    emptyTrainingNotNil,
		"cancelled context is error": trainingCancelled,
	}
	for name, fn := range cases {
		t.Run(name, func(t *testing.T) { fn(t, newRepo(t)) })
	}
}

// check fails t when err is not nil.
func check(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

// wantEqual fails t unless got equals want, following pointers and slices.
func wantEqual(t *testing.T, got, want any) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %+v, want %+v", got, want)
	}
}

// createWorkout stores w for userID and returns what is stored and whether it was new.
func createWorkout(t *testing.T, repo workout.TrainingRepository, userID string, w workout.Workout) (workout.Workout, bool) {
	t.Helper()
	stored, created, err := repo.CreateWorkout(context.Background(), userID, w)
	check(t, err)
	return stored, created
}

// putProgram stores p for userID and returns the winner.
func putProgram(t *testing.T, repo workout.TrainingRepository, userID string, p workout.Program) workout.Program {
	t.Helper()
	stored, err := repo.PutProgramIfNewer(context.Background(), userID, p)
	check(t, err)
	return stored
}

// createNeverOverwrites checks a second create keeps and returns the first copy.
func createNeverOverwrites(t *testing.T, repo workout.TrainingRepository) {
	first := NewWorkout(workout1, 8)
	_, created := createWorkout(t, repo, UserA, first)
	wantEqual(t, created, true)
	stored, created := createWorkout(t, repo, UserA, NewWorkout(workout1, 9))
	wantEqual(t, created, false)
	wantEqual(t, stored, first)
}

// usersAreSeparate checks that one user cannot read or affect another's record,
// even under the same ID.
func usersAreSeparate(t *testing.T, repo workout.TrainingRepository) {
	ctx := context.Background()
	createWorkout(t, repo, UserA, NewWorkout(workout1, 8))
	putProgram(t, repo, UserA, NewProgram(program1, "A", 10))

	ids, err := repo.WorkoutIDs(ctx, UserB)
	check(t, err)
	wantEqual(t, ids, []string{})
	list, err := repo.Workouts(ctx, UserB, []string{workout1})
	check(t, err)
	wantEqual(t, list, []workout.Workout{})
	programs, err := repo.Programs(ctx, UserB)
	check(t, err)
	wantEqual(t, programs, []workout.Program{})

	_, created := createWorkout(t, repo, UserB, NewWorkout(workout1, 9))
	wantEqual(t, created, true)
	putProgram(t, repo, UserB, NewProgram(program1, "B", 20))

	list, err = repo.Workouts(ctx, UserA, []string{workout1, workout2, workout1})
	check(t, err)
	wantEqual(t, list, []workout.Workout{NewWorkout(workout1, 8)})
	programs, err = repo.Programs(ctx, UserA)
	check(t, err)
	wantEqual(t, programs, []workout.Program{NewProgram(program1, "A", 10)})
}

// newerProgramWins checks "last writer wins", a tie and a tombstone.
func newerProgramWins(t *testing.T, repo workout.TrainingRepository) {
	first := NewProgram(program1, "First", 10)
	wantEqual(t, putProgram(t, repo, UserA, first), first)
	wantEqual(t, putProgram(t, repo, UserA, NewProgram(program1, "Tie", 10)), first)
	wantEqual(t, putProgram(t, repo, UserA, NewProgram(program1, "Older", 9)), first)
	gone := workout.Program{ID: program1, UpdatedAt: 11, Deleted: true}
	wantEqual(t, putProgram(t, repo, UserA, gone), gone)
	programs, err := repo.Programs(context.Background(), UserA)
	check(t, err)
	wantEqual(t, programs, []workout.Program{gone})
}

// deleteRemovesOwnData checks DeleteTraining leaves the other user alone.
func deleteRemovesOwnData(t *testing.T, repo workout.TrainingRepository) {
	ctx := context.Background()
	for _, user := range []string{UserA, UserB} {
		createWorkout(t, repo, user, NewWorkout(workout1, 8))
		putProgram(t, repo, user, NewProgram(program1, "P", 10))
	}
	check(t, repo.DeleteTraining(ctx, UserA))
	ids, err := repo.WorkoutIDs(ctx, UserA)
	check(t, err)
	wantEqual(t, ids, []string{})
	programs, err := repo.Programs(ctx, UserA)
	check(t, err)
	wantEqual(t, programs, []workout.Program{})
	ids, err = repo.WorkoutIDs(ctx, UserB)
	check(t, err)
	wantEqual(t, ids, []string{workout1})
}

// emptyTrainingNotNil checks empty results are non-nil slices (JSON [] not null).
func emptyTrainingNotNil(t *testing.T, repo workout.TrainingRepository) {
	ctx := context.Background()
	list, err := repo.Workouts(ctx, UserA, nil)
	check(t, err)
	wantEqual(t, list, []workout.Workout{})
}

// trainingCancelled checks every method fails with context.Canceled.
func trainingCancelled(t *testing.T, repo workout.TrainingRepository) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	_, idsErr := repo.WorkoutIDs(ctx, UserA)
	_, getErr := repo.Workouts(ctx, UserA, []string{workout1})
	_, _, createErr := repo.CreateWorkout(ctx, UserA, NewWorkout(workout1, 8))
	_, listErr := repo.Programs(ctx, UserA)
	_, putErr := repo.PutProgramIfNewer(ctx, UserA, NewProgram(program1, "P", 1))
	deleteErr := repo.DeleteTraining(ctx, UserA)
	for i, err := range []error{idsErr, getErr, createErr, listErr, putErr, deleteErr} {
		if !errors.Is(err, context.Canceled) {
			t.Errorf("method %d: want context.Canceled, got %v", i, err)
		}
	}
}
