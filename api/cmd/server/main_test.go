package main

import (
	"context"
	"io"
	"log/slog"
	"net"
	"net/http"
	"strings"
	"testing"
	"time"

	"personaltrainer/api/internal/httpapi"
	"personaltrainer/api/internal/workout"
)

// testDeps returns the dependencies the server builds without a database and
// without settings. t is the test handle; log receives the start-up lines.
func testDeps(t *testing.T, log *slog.Logger) httpapi.Deps {
	t.Helper()
	repos, _, err := newRepositories(context.Background(), "", log)
	if err != nil {
		t.Fatal(err)
	}
	return newDeps(repos, func(string) string { return "" }, log)
}

// startServer runs the server on a random local port and returns its base URL,
// the function that stops it (what Ctrl+C does) and the channel run reports on.
// handler serves the requests; t is the test handle.
func startServer(t *testing.T, handler http.Handler) (url string, stop context.CancelFunc, done <-chan error) {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	t.Cleanup(cancel)
	ch := make(chan error, 1)
	go func() { ch <- run(ctx, ln, handler) }()
	return "http://" + ln.Addr().String(), cancel, ch
}

// waitDone fails the test unless run returns nil within a few seconds.
// done is the channel from startServer; t is the test handle.
func waitDone(t *testing.T, done <-chan error) {
	t.Helper()
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("want clean shutdown, got %v", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("run did not return after cancel")
	}
}

// TestRunServesAndShutsDownCleanly starts the real handler, makes one request,
// stops the server and checks that run returns nil.
func TestRunServesAndShutsDownCleanly(t *testing.T) {
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	url, stop, done := startServer(t, httpapi.NewHandler(testDeps(t, log), log))

	resp, err := http.Get(url + "/exercises?group=legs") //nolint:noctx // short test call
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("want 200, got %d", resp.StatusCode)
	}
	stop()
	waitDone(t, done)
}

// TestShutdownDrainsInFlightRequest stops the server while a request is still
// running and checks that the request finishes with 200 before run returns.
// This is the point of graceful shutdown (and of not tying BaseContext to the stop signal).
func TestShutdownDrainsInFlightRequest(t *testing.T) {
	started := make(chan struct{})
	slow := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		close(started)
		time.Sleep(300 * time.Millisecond)
		w.WriteHeader(http.StatusOK)
	})
	url, stop, done := startServer(t, slow)

	status := make(chan int, 1)
	go func() {
		resp, err := http.Get(url) //nolint:noctx // short test call
		if err != nil {
			status <- -1
			return
		}
		_ = resp.Body.Close()
		status <- resp.StatusCode
	}()
	<-started
	stop()
	waitDone(t, done)
	if got := <-status; got != http.StatusOK {
		t.Fatalf("in-flight request should finish with 200, got %d", got)
	}
}

// TestNewRepositoriesWithoutDSNUsesMemory checks an empty DATABASE_URL selects
// the in-memory repository and needs no database.
func TestNewRepositoriesWithoutDSNUsesMemory(t *testing.T) {
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	repos, closeRepos, err := newRepositories(context.Background(), "", log)
	if err != nil {
		t.Fatal(err)
	}
	defer closeRepos()
	if _, ok := repos.exercises.(*workout.MemoryRepository); !ok {
		t.Fatalf("want *workout.MemoryRepository, got %T", repos.exercises)
	}
}

// TestNewRepositoryBadDSNDoesNotEchoIt checks the error is safe to log.
func TestNewRepositoryBadDSNDoesNotEchoIt(t *testing.T) {
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	const dsn = "postgres://someuser:secretpw@[::1/somedb"
	_, _, err := newRepositories(context.Background(), dsn, log)
	if err == nil {
		t.Fatal("want an error for an unparsable URL")
	}
	for _, bad := range []string{"secretpw", "someuser", "somedb"} {
		if strings.Contains(err.Error(), bad) {
			t.Errorf("error leaks %q: %v", bad, err)
		}
	}
}

// TestParseProxies checks the TRUSTED_PROXIES setting.
func TestParseProxies(t *testing.T) {
	got, err := parseProxies("172.30.0.0/24, 10.0.0.0/8")
	if err != nil || len(got) != 2 {
		t.Fatalf("want two networks, got %v, %v", got, err)
	}
	if got, err := parseProxies(""); err != nil || got != nil {
		t.Fatalf("empty must mean none, got %v, %v", got, err)
	}
	for _, bad := range []string{"172.30.0.1", "172.30.0.0/24,", "secretvalue"} {
		_, err := parseProxies(bad)
		if err == nil || strings.Contains(err.Error(), bad) {
			t.Errorf("%q: want an error without the value, got %v", bad, err)
		}
	}
}
