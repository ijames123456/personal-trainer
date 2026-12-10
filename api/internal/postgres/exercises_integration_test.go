package postgres

import (
	"context"
	"errors"
	"io/fs"
	"os"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"personaltrainer/api/internal/workout"
	"personaltrainer/api/internal/workout/repotest"
)

// mustSub returns the embedded migrations directory; t is the test handle.
func mustSub(t *testing.T) fs.FS {
	t.Helper()
	sub, err := fs.Sub(migrationFiles, "migrations")
	if err != nil {
		t.Fatal(err)
	}
	return sub
}

// newTestPool opens the test database, applies migrations and empties the table.
// It skips the test when TEST_DATABASE_URL is empty, and FAILS (never skips)
// when the database name does not end in _test: a wrong setting must be loud
// because these tests delete data. t is the test handle.
func newTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL not set; integration test skipped")
	}
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal(ErrInvalidURL)
	}
	if err := requireTestDatabase(cfg.ConnConfig.Database); err != nil {
		t.Fatal(err)
	}
	pool, err := Open(context.Background(), dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := Migrate(context.Background(), pool); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(context.Background(), "TRUNCATE exercises"); err != nil {
		t.Fatal(err)
	}
	return pool
}

// TestPostgresRepositoryContract runs the shared contract against PostgreSQL.
// Each case gets an emptied table; the cases run one after another.
func TestPostgresRepositoryContract(t *testing.T) {
	pool := newTestPool(t)
	repotest.Run(t, func(t *testing.T) workout.Repository {
		if _, err := pool.Exec(context.Background(), "TRUNCATE exercises"); err != nil {
			t.Fatal(err)
		}
		return NewExerciseRepository(pool)
	})
}

// TestMigrateTwiceIsANoOp checks a second run applies nothing and keeps one row per file.
func TestMigrateTwiceIsANoOp(t *testing.T) {
	pool := newTestPool(t)
	if err := Migrate(context.Background(), pool); err != nil {
		t.Fatal(err)
	}
	var n int
	if err := pool.QueryRow(context.Background(), "SELECT count(*) FROM schema_migrations").Scan(&n); err != nil {
		t.Fatal(err)
	}
	want, err := loadMigrations(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	if n != len(want) {
		t.Fatalf("schema_migrations has %d rows, want %d", n, len(want))
	}
}

// TestMigrateRefusesAChangedFile checks the forward-only rule: a file that was
// applied and then edited makes migrate fail.
func TestMigrateRefusesAChangedFile(t *testing.T) {
	pool := newTestPool(t)
	changed := fstest.MapFS{"0001_create_exercises.sql": {Data: []byte("SELECT 'edited';")}}
	err := migrate(context.Background(), pool, changed)
	// Check the message too: any other failure (lock, connection) must not pass.
	if err == nil || !strings.Contains(err.Error(), "changed after it was applied") {
		t.Fatalf("want a changed-migration error, got %v", err)
	}
}

// TestDatabaseRejectsAnUnknownGroup checks the CHECK constraint is a second
// line of defence, even for SQL that skips workout.Validate.
func TestDatabaseRejectsAnUnknownGroup(t *testing.T) {
	pool := newTestPool(t)
	_, err := pool.Exec(context.Background(),
		"INSERT INTO exercises (id, name, muscle_group) VALUES ($1, $2, $3)",
		"e_00000000000000000000000000000001", "X", "nose")
	if err == nil {
		t.Fatal("want a CHECK violation, got nil")
	}
}

// TestCancelDuringQueryKeepsContextError cancels while a query is running on the
// server (pg_sleep) and checks the driver error still matches context.Canceled,
// which the HTTP layer maps to 499. A context cancelled before the call would
// not prove this: the pool would fail before any query is sent.
func TestCancelDuringQueryKeepsContextError(t *testing.T) {
	pool := newTestPool(t)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	timer := time.AfterFunc(100*time.Millisecond, cancel)
	defer timer.Stop()
	start := time.Now()
	_, err := pool.Exec(ctx, "SELECT pg_sleep(5)")
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("want context.Canceled, got %v", err)
	}
	if time.Since(start) > 3*time.Second {
		t.Fatal("the query was not stopped by the cancel")
	}
}

// TestPendingOnAMigratedDatabase checks that the start-up check passes after Migrate.
func TestPendingOnAMigratedDatabase(t *testing.T) {
	pool := newTestPool(t)
	n, err := Pending(context.Background(), pool)
	if err != nil || n != 0 {
		t.Fatalf("want 0 pending, got %d, %v", n, err)
	}
}
