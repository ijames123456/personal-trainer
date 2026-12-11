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
	"net/netip"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"personaltrainer/api/internal/auth"
	"personaltrainer/api/internal/httpapi"
	"personaltrainer/api/internal/postgres"
	"personaltrainer/api/internal/profile"
	"personaltrainer/api/internal/workout"
)

// defaultAddr is loopback only: nothing outside this machine can connect, and
// Windows does not show a firewall prompt for it.
const defaultAddr = "127.0.0.1:8080"

// shutdownTimeout is how long in-flight requests get to finish after Ctrl+C.
const shutdownTimeout = 10 * time.Second

// connectTimeout is how long start-up waits for the database.
const connectTimeout = 5 * time.Second

// attemptsPerMinute limits sign-up, sign-in and password checks per key.
const attemptsPerMinute = 5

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
	// Settings are read before the database, so a typing mistake fails at once.
	proxies, err := parseProxies(os.Getenv("TRUSTED_PROXIES"))
	if err != nil {
		_ = ln.Close()
		return err
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	repos, closeRepos, err := newRepositories(ctx, os.Getenv("DATABASE_URL"), log)
	if err != nil {
		_ = ln.Close()
		return err
	}
	defer closeRepos()
	log.Info("listening", "addr", ln.Addr().String())
	deps := newDeps(repos, os.Getenv, log)
	deps.TrustedProxies = proxies
	handler := httpapi.NewHandler(deps, log)
	return run(ctx, ln, handler)
}

// newDeps builds the use cases on repos. getenv reads the settings
// (os.Getenv in the server); log warns about settings that are for development.
func newDeps(repos repositories, getenv func(string) string, log *slog.Logger) httpapi.Deps {
	allowSignup := getenv("ALLOW_SIGNUP") == "1"
	// Secure unless explicitly turned off: forgetting the variable is safe.
	secureCookie := getenv("COOKIE_SECURE") != "0"
	if allowSignup {
		log.Warn("sign-up is open (ALLOW_SIGNUP=1)")
	}
	if !secureCookie {
		log.Warn("the session cookie is sent over plain HTTP (COOKIE_SECURE=0); development only")
	}
	return httpapi.Deps{
		Exercises:    workout.NewService(repos.exercises),
		Accounts:     auth.NewService(repos.accounts, auth.NewHasher(), time.Now),
		Profiles:     profile.NewService(repos.profiles, time.Now),
		Training:     workout.NewTrainingService(repos.training, time.Now),
		Attempts:     auth.NewLimiter(attemptsPerMinute, time.Minute, time.Now),
		AllowSignup:  allowSignup,
		SecureCookie: secureCookie,
	}
}

// parseProxies reads TRUSTED_PROXIES: networks such as "172.30.0.0/24",
// separated by commas. list is the setting. An empty list returns nil. A bad
// entry is an error, so a typing mistake cannot silently put every user in the
// proxy's rate limit. The error does not repeat the value.
func parseProxies(list string) ([]netip.Prefix, error) {
	if list == "" {
		return nil, nil
	}
	var out []netip.Prefix
	for item := range strings.SplitSeq(list, ",") {
		prefix, err := netip.ParsePrefix(strings.TrimSpace(item))
		if err != nil {
			return nil, errors.New("TRUSTED_PROXIES must be a comma-separated list of CIDR networks")
		}
		out = append(out, prefix)
	}
	return out, nil
}

// repositories is the storage of every domain.
type repositories struct {
	exercises workout.Repository
	accounts  auth.Repository
	profiles  profile.Repository
	training  workout.TrainingRepository
}

// newRepositories picks the storage: PostgreSQL when dsn is set, otherwise
// memory (so `go run` still works without Docker). It returns the repositories
// and a function that releases them; call that function once on shutdown.
// The log line and the errors never contain dsn.
// ctx bounds the connect attempt; log is the server logger.
func newRepositories(ctx context.Context, dsn string, log *slog.Logger) (repositories, func(), error) {
	if dsn == "" {
		log.Info("storage", "kind", "memory")
		return repositories{
			exercises: workout.NewMemoryRepository(),
			accounts:  auth.NewMemoryRepository(),
			profiles:  profile.NewMemoryRepository(),
			training:  workout.NewMemoryTrainingRepository(),
		}, func() {}, nil
	}
	connectCtx, cancel := context.WithTimeout(ctx, connectTimeout)
	defer cancel()
	pool, err := postgres.Open(connectCtx, dsn)
	if err != nil {
		return repositories{}, nil, fmt.Errorf("open database: %w", err)
	}
	if err := requireMigrated(connectCtx, pool); err != nil {
		pool.Close()
		return repositories{}, nil, err
	}
	log.Info("storage", "kind", "postgres")
	return repositories{
		exercises: postgres.NewExerciseRepository(pool),
		accounts:  postgres.NewAuthRepository(pool),
		profiles:  postgres.NewProfileRepository(pool),
		training:  postgres.NewTrainingRepository(pool),
	}, pool.Close, nil
}

// requireMigrated returns an error unless every embedded migration is applied
// on pool. Without it the server would start and answer 500 to every request.
// ctx bounds the check.
func requireMigrated(ctx context.Context, pool *pgxpool.Pool) error {
	pending, err := postgres.Pending(ctx, pool)
	if err != nil {
		return err // Pending already says what failed
	}
	if pending > 0 {
		return fmt.Errorf("database is not migrated (%d pending); run cmd/migrate", pending)
	}
	return nil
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
