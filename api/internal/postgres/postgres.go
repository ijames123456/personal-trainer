// Package postgres stores workout data in PostgreSQL using pgx.
// It owns SQL, the connection pool and migrations; business rules stay in
// internal/workout.
package postgres

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"
)

// ErrInvalidURL is returned by Open when the connection URL cannot be parsed.
// It is a fixed message on purpose: pgx parse errors echo parts of the URL.
var ErrInvalidURL = errors.New("invalid database URL")

// ErrConnect: Open returns it when the database cannot be reached; repository
// methods wrap it (match with errors.Is) when they cannot connect.
// It carries no host, user or password for the same reason.
var ErrConnect = errors.New("cannot connect to database")

// Open creates a connection pool for dsn and checks it with Ping.
// ctx bounds the connect attempt (pass a context with a timeout); dsn is a
// postgres:// URL. The pool lives for the whole process: create it once at
// start-up and call Close on shutdown, never one per request.
// Errors never contain the DSN, so they are safe to log.
func Open(ctx context.Context, dsn string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, ErrInvalidURL // do not wrap err: it can echo the URL
	}
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, ErrConnect
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, connectError(ctx)
	}
	return pool, nil
}

// connectError returns ErrConnect, plus ctx.Err() when ctx is done, so a
// caller can still tell a timeout from a refused connection.
func connectError(ctx context.Context) error {
	if ctxErr := ctx.Err(); ctxErr != nil {
		return fmt.Errorf("%w: %w", ErrConnect, ctxErr)
	}
	return ErrConnect
}

// requireTestDatabase returns an error unless name ends in _test.
// Integration tests delete data, so they must never run against another database.
func requireTestDatabase(name string) error {
	if !strings.HasSuffix(name, "_test") {
		return errors.New("database name must end in _test")
	}
	return nil
}
