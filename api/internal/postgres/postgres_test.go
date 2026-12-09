package postgres

import (
	"context"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"personaltrainer/api/internal/workout"
)

// TestRequireTestDatabase checks the guard that protects real data.
func TestRequireTestDatabase(t *testing.T) {
	cases := map[string]bool{
		"personal_trainer_test": true,
		"_test":                 true,
		"personal_trainer":      false,
		"test_personal_trainer": false,
		"":                      false,
	}
	for name, ok := range cases {
		err := requireTestDatabase(name)
		if (err == nil) != ok {
			t.Errorf("requireTestDatabase(%q) = %v, want ok=%v", name, err, ok)
		}
	}
}

// TestLoadMigrationsSortsByName checks files are applied in name order, not map order.
func TestLoadMigrationsSortsByName(t *testing.T) {
	fsys := fstest.MapFS{
		"0002_b.sql": {Data: []byte("SELECT 2;")},
		"0001_a.sql": {Data: []byte("SELECT 1;")},
		"notes.txt":  {Data: []byte("ignored")},
	}
	got, err := loadMigrations(fsys)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got[0].version != "0001_a" || got[1].version != "0002_b" {
		t.Fatalf("unexpected migrations: %+v", got)
	}
}

// TestChecksumChangesWithContent checks one changed byte changes the checksum.
func TestChecksumChangesWithContent(t *testing.T) {
	a, b := checksum([]byte("SELECT 1;")), checksum([]byte("SELECT 2;"))
	if a == b || a != checksum([]byte("SELECT 1;")) {
		t.Fatal("checksum must be stable and content-sensitive")
	}
}

// TestEmbeddedMigrationsLoad checks the real embedded files are found.
func TestEmbeddedMigrationsLoad(t *testing.T) {
	got, err := loadMigrations(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	if len(got) == 0 || got[0].version != "0001_create_exercises" {
		t.Fatalf("unexpected embedded migrations: %+v", got)
	}
}

// TestRepositoryErrorsDoNotLeakConnectionDetails checks that when the database
// is unreachable after start-up, errors from the repository carry no user,
// database or host: the HTTP layer logs them. pgxpool connects lazily, so the
// pool is created without a server and the first query fails to connect.
func TestRepositoryErrorsDoNotLeakConnectionDetails(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, "postgres://someuser:secretpw@127.0.0.1:1/somedb?sslmode=disable")
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	repo := NewExerciseRepository(pool)
	_, getErr := repo.Get(ctx, "e_00000000000000000000000000000001")
	_, listErr := repo.ListByGroup(ctx, workout.Core)
	saveErr := repo.Save(ctx, workout.Exercise{ID: "e_00000000000000000000000000000001", Name: "X", Group: workout.Core})
	for _, err := range []error{getErr, listErr, saveErr} {
		if err == nil {
			t.Fatal("want an error from an unreachable database")
		}
		for _, bad := range []string{"secretpw", "someuser", "127.0.0.1", "somedb"} {
			if strings.Contains(err.Error(), bad) {
				t.Errorf("error leaks %q: %v", bad, err)
			}
		}
	}
}

// TestOpenErrorsDoNotLeakTheURL checks a bad URL and an unreachable server both
// give errors with no password, user or host: main logs these errors.
func TestOpenErrorsDoNotLeakTheURL(t *testing.T) {
	const secret = "secretpw"
	urls := []string{
		"postgres://someuser:" + secret + "@127.0.0.1:1/somedb?sslmode=disable",
		"postgres://someuser:" + secret + "@[::1/somedb", // unparsable
		"not a url " + secret,
	}
	for _, dsn := range urls {
		// A short timeout: a refused port can take about 2 s on Windows.
		ctx, cancel := context.WithTimeout(context.Background(), 500*time.Millisecond)
		_, err := Open(ctx, dsn)
		cancel()
		if err == nil {
			t.Fatalf("Open(%q) succeeded, want error", dsn)
		}
		for _, bad := range []string{secret, "someuser", "127.0.0.1", "somedb"} {
			if strings.Contains(err.Error(), bad) {
				t.Errorf("error leaks %q: %v", bad, err)
			}
		}
	}
}
