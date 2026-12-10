package postgres

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"personaltrainer/api/internal/auth"
	authtest "personaltrainer/api/internal/auth/repotest"
	"personaltrainer/api/internal/profile"
	profiletest "personaltrainer/api/internal/profile/repotest"
	"personaltrainer/api/internal/workout"
	"personaltrainer/api/internal/workout/repotest"
)

// emptyAccounts removes every user; the cascade takes sessions and profiles.
// t is the test handle; pool is the test database.
func emptyAccounts(t *testing.T, pool *pgxpool.Pool) {
	t.Helper()
	if _, err := pool.Exec(context.Background(), "TRUNCATE users CASCADE"); err != nil {
		t.Fatal(err)
	}
}

// addUser creates a synthetic account with the given ID and name in repo.
func addUser(t *testing.T, repo auth.Repository, id, name string) {
	t.Helper()
	u := auth.User{ID: id, Username: name, PasswordHash: "x", CreatedAt: time.Now()}
	if err := repo.CreateUser(context.Background(), u); err != nil {
		t.Fatal(err)
	}
}

// TestPostgresAuthContract runs the auth contract against PostgreSQL.
func TestPostgresAuthContract(t *testing.T) {
	pool := newTestPool(t)
	authtest.Run(t, func(t *testing.T) auth.Repository {
		emptyAccounts(t, pool)
		return NewAuthRepository(pool)
	})
}

// TestPostgresProfileContract runs the profile contract against PostgreSQL.
// The table has a foreign key, so the two owners are created first.
func TestPostgresProfileContract(t *testing.T) {
	pool := newTestPool(t)
	profiletest.Run(t, func(t *testing.T) profile.Repository {
		emptyAccounts(t, pool)
		users := NewAuthRepository(pool)
		addUser(t, users, profiletest.UserA, "user-a")
		addUser(t, users, profiletest.UserB, "user-b")
		return NewProfileRepository(pool)
	})
}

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
}

// TestDeleteUserCascadesToProfile checks that no health data outlives the account.
func TestDeleteUserCascadesToProfile(t *testing.T) {
	pool := newTestPool(t)
	emptyAccounts(t, pool)
	users, profiles := NewAuthRepository(pool), NewProfileRepository(pool)
	addUser(t, users, profiletest.UserA, "user-a")
	p, err := profile.Restore(profile.Input{
		WeightKg: 70, HeightCm: 170, BirthYear: 1996,
		Sex: profile.Male, Activity: profile.Light, Goal: profile.Lose,
	})
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	if _, err := profiles.PutIfNewer(ctx, profiletest.UserA, profile.Record{Profile: p, SavedAt: time.UnixMilli(1)}); err != nil {
		t.Fatal(err)
	}
	if err := users.DeleteUser(ctx, profiletest.UserA); err != nil {
		t.Fatal(err)
	}
	if _, err := profiles.Get(ctx, profiletest.UserA); !errors.Is(err, profile.ErrNotFound) {
		t.Fatalf("the profile survived: %v", err)
	}
}
