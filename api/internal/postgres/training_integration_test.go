package postgres

import (
	"context"
	"strings"
	"testing"

	"personaltrainer/api/internal/workout"
	"personaltrainer/api/internal/workout/repotest"
)

// TestPostgresTrainingContract runs the training contract against PostgreSQL.
// The tables have a foreign key, so the two owners are created first.
func TestPostgresTrainingContract(t *testing.T) {
	pool := newTestPool(t)
	repotest.RunTraining(t, func(t *testing.T) workout.TrainingRepository {
		emptyAccounts(t, pool)
		users := NewAuthRepository(pool)
		addUser(t, users, repotest.UserA, "user-a")
		addUser(t, users, repotest.UserB, "user-b")
		return NewTrainingRepository(pool)
	})
}

// TestDeleteUserCascadesToTraining checks that no training data outlives the account.
func TestDeleteUserCascadesToTraining(t *testing.T) {
	pool := newTestPool(t)
	emptyAccounts(t, pool)
	ctx := context.Background()
	users := NewAuthRepository(pool)
	addUser(t, users, repotest.UserA, "user-a")
	repo := NewTrainingRepository(pool)
	if _, _, err := repo.CreateWorkout(ctx, repotest.UserA, repotest.NewWorkout("w_00000000000000000000000000000001", 8)); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.PutProgramIfNewer(ctx, repotest.UserA, repotest.NewProgram("p_00000000000000000000000000000001", "P", 1)); err != nil {
		t.Fatal(err)
	}
	if err := users.DeleteUser(ctx, repotest.UserA); err != nil {
		t.Fatal(err)
	}
	var rows int
	const q = "SELECT (SELECT count(*) FROM workouts) + (SELECT count(*) FROM programs)"
	if err := pool.QueryRow(ctx, q).Scan(&rows); err != nil || rows != 0 {
		t.Fatalf("training rows outlived the account: %d %v", rows, err)
	}
}

// TestUnreadableRowDoesNotQuoteValue stores a body the current type cannot read
// and checks that the error, which reaches the log, does not quote it.
func TestUnreadableRowDoesNotQuoteValue(t *testing.T) {
	pool := newTestPool(t)
	emptyAccounts(t, pool)
	ctx := context.Background()
	addUser(t, NewAuthRepository(pool), repotest.UserA, "user-a")
	const q = `INSERT INTO programs (user_id, id, body, updated_at_ms)
		VALUES ($1, 'p_00000000000000000000000000000001', '{"updated_at": 8.5}', 1)`
	if _, err := pool.Exec(ctx, q, repotest.UserA); err != nil {
		t.Fatal(err)
	}
	_, err := NewTrainingRepository(pool).Programs(ctx, repotest.UserA)
	if err == nil || strings.Contains(err.Error(), "8.5") {
		t.Fatalf("want an error without the value, got %v", err)
	}
	// The single-row read after an upsert has its own error path.
	_, err = NewTrainingRepository(pool).PutProgramIfNewer(ctx, repotest.UserA,
		repotest.NewProgram("p_00000000000000000000000000000001", "P", 1))
	if err == nil || strings.Contains(err.Error(), "8.5") {
		t.Fatalf("want an error without the value, got %v", err)
	}
}
