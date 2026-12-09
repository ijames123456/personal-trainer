// Command server runs the personal-trainer HTTP API.
// It only wires the parts together; the rules live in internal/workout and the
// HTTP details in internal/httpapi.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"personaltrainer/api/internal/httpapi"
	"personaltrainer/api/internal/postgres"
	"personaltrainer/api/internal/workout"
)

// defaultAddr is loopback only: nothing outside this machine can connect, and
// Windows does not show a firewall prompt for it.
const defaultAddr = "127.0.0.1:8080"

// shutdownTimeout is how long in-flight requests get to finish after Ctrl+C.
const shutdownTimeout = 10 * time.Second

// connectTimeout is how long start-up waits for the database.
const connectTimeout = 5 * time.Second

// main exits with status 1 when the server stops with an error.
func main() {
	log := slog.New(slog.NewTextHandler(os.Stderr, nil))
	if err := listenAndRun(log); err != nil {
		log.Error("server stopped", "error", err)
		os.Exit(1)
	}
}

// listenAndRun opens the listener on $ADDR (or defaultAddr) and serves until
// Ctrl+C or SIGTERM. log is the server logger. It returns nil on a clean shutdown.
func listenAndRun(log *slog.Logger) error {
	addr := os.Getenv("ADDR")
	if addr == "" {
		addr = defaultAddr
	}
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		return fmt.Errorf("listen: %w", err)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	repo, closeRepo, err := newRepository(ctx, os.Getenv("DATABASE_URL"), log)
	if err != nil {
		_ = ln.Close()
		return err
	}
	defer closeRepo()
	log.Info("listening", "addr", ln.Addr().String())
	handler := httpapi.NewHandler(workout.NewService(repo), log)
	return run(ctx, ln, handler)
}

// newRepository picks the storage: PostgreSQL when dsn is set, otherwise memory
// (so `go run` still works without Docker). It returns the repository and a
// function that releases it; call that function once on shutdown.
// The log line and the errors never contain dsn.
// ctx bounds the connect attempt; log is the server logger.
func newRepository(ctx context.Context, dsn string, log *slog.Logger) (workout.Repository, func(), error) {
	if dsn == "" {
		log.Info("storage", "kind", "memory")
		return workout.NewMemoryRepository(), func() {}, nil
	}
	connectCtx, cancel := context.WithTimeout(ctx, connectTimeout)
	defer cancel()
	pool, err := postgres.Open(connectCtx, dsn)
	if err != nil {
		return nil, nil, fmt.Errorf("open database: %w", err)
	}
	log.Info("storage", "kind", "postgres")
	return postgres.NewExerciseRepository(pool), pool.Close, nil
}

// run serves the API on ln until ctx is done, then shuts down gracefully:
// it stops accepting, waits up to shutdownTimeout for in-flight requests, and
// returns nil (or an error if draining outlasts shutdownTimeout).
// It is separate from main so a test can start and stop it, and it takes the handler so a test can give it a slow one.
// ctx is the stop signal; ln is the listener; handler serves the requests.
func run(ctx context.Context, ln net.Listener, handler http.Handler) error {
	srv := &http.Server{
		Handler: handler,
		// Without these a slow or silent client can hold a connection forever.
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      10 * time.Second,
		IdleTimeout:       60 * time.Second,
		// BaseContext is not set to ctx on purpose: it would cancel in-flight
		// requests the moment Ctrl+C arrives, so there would be nothing to drain.
	}
	errCh := make(chan error, 1)
	go func() { errCh <- srv.Serve(ln) }()

	select {
	case err := <-errCh:
		return err // Serve failed before any shutdown request
	case <-ctx.Done():
	}
	shutCtx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
	defer cancel()
	if err := srv.Shutdown(shutCtx); err != nil {
		return fmt.Errorf("shutdown: %w", err)
	}
	if err := <-errCh; !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}
