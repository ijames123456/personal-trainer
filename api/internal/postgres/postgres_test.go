package postgres

import (
	"context"
	"errors"
	"net"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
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
		assertNoLeak(t, err)
	}
}

// assertNoLeak fails the test unless err is non-nil and holds no password, user,
// host or database name of the test URLs. t is the test handle.
func assertNoLeak(t *testing.T, err error) {
	t.Helper()
	if err == nil {
		t.Fatal("want an error from an unreachable database")
	}
	for _, bad := range []string{"secretpw", "someuser", "127.0.0.1", "somedb"} {
		if strings.Contains(err.Error(), bad) {
			t.Errorf("error leaks %q: %v", bad, err)
		}
	}
}

// silentServer listens on a local port and never accepts or answers: the TCP
// connect succeeds (the OS queues it) but the Postgres handshake hangs, so the
// connect lasts until the context ends, with no real database.
// It returns the pool URL; t cleans the listener up.
func silentServer(t *testing.T) string {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = ln.Close() })
	return "postgres://someuser:secretpw@" + ln.Addr().String() + "/somedb?sslmode=disable"
}

// TestRepositoryKeepsContextErrorWhenConnecting checks that a deadline or a
// cancel while the pool is connecting still matches errors.Is after the
// repository wraps it (the HTTP layer needs context.Canceled for its 499 path),
// and that nothing leaks. Here pgxpool returns the plain context error, so the
// ConnectError branch of dbError is covered by TestDBErrorKeepsContextCause.
func TestRepositoryKeepsContextErrorWhenConnecting(t *testing.T) {
	pool, err := pgxpool.New(context.Background(), silentServer(t))
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	repo := NewExerciseRepository(pool)

	timeoutCtx, stopTimeout := context.WithTimeout(context.Background(), 200*time.Millisecond)
	defer stopTimeout()
	_, err = repo.Get(timeoutCtx, "e_00000000000000000000000000000001")
	assertNoLeak(t, err)
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Errorf("want DeadlineExceeded, got %v", err)
	}

	cancelCtx, cancel := context.WithCancel(context.Background())
	defer cancel()
	timer := time.AfterFunc(200*time.Millisecond, cancel)
	defer timer.Stop()
	_, err = repo.ListByGroup(cancelCtx, workout.Core)
	assertNoLeak(t, err)
	if !errors.Is(err, context.Canceled) {
		t.Errorf("want Canceled, got %v", err)
	}
}

// TestDBErrorKeepsContextCause feeds dbError a real pgconn connect error that
// ended because the context did. It checks the result is ErrConnect plus the
// context error, with nothing leaked: the guard branch the repository tests do
// not reach, because pgxpool hands them the plain context error.
func TestDBErrorKeepsContextCause(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 200*time.Millisecond)
	defer cancel()
	_, connErr := pgconn.Connect(ctx, silentServer(t))
	if connErr == nil {
		t.Fatal("want a connect error")
	}
	var ce *pgconn.ConnectError
	if !errors.As(connErr, &ce) {
		t.Skipf("pgconn returned %T, not *pgconn.ConnectError: branch not reachable this way", connErr)
	}
	got := dbError("op", connErr)
	assertNoLeak(t, got)
	if !errors.Is(got, ErrConnect) || !errors.Is(got, context.DeadlineExceeded) {
		t.Errorf("want ErrConnect and DeadlineExceeded, got %v", got)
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

// TestCountPending checks the three states of a migration file.
func TestCountPending(t *testing.T) {
	files := []migration{{version: "0001", sum: "a"}, {version: "0002", sum: "b"}}
	if n, err := countPending(files, map[string]string{"0001": "a"}); err != nil || n != 1 {
		t.Fatalf("want 1 pending, got %d, %v", n, err)
	}
	if n, err := countPending(files, map[string]string{"0001": "a", "0002": "b"}); err != nil || n != 0 {
		t.Fatalf("want 0 pending, got %d, %v", n, err)
	}
	if _, err := countPending(files, map[string]string{"0001": "changed"}); err == nil {
		t.Fatal("a changed file must be an error")
	}
}
