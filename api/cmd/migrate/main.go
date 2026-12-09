// Command migrate applies the database migrations and exits.
// It is a separate command, not part of the server, so a schema change is a
// deliberate step. It only wires things together; the logic is in internal/postgres.
package main

import (
	"context"
	"errors"
	"fmt"
	"os"
	"time"

	"personaltrainer/api/internal/postgres"
)

// timeout bounds connecting and migrating together.
const timeout = 10 * time.Second

// main exits with status 1 on any error. Errors never contain the database URL.
func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "migrate failed:", err)
		os.Exit(1)
	}
	fmt.Fprintln(os.Stderr, "migrations are up to date")
}

// run reads DATABASE_URL, connects and applies the migrations.
func run() error {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		return errors.New("DATABASE_URL is not set")
	}
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	pool, err := postgres.Open(ctx, dsn)
	if err != nil {
		return err
	}
	defer pool.Close()
	return postgres.Migrate(ctx, pool)
}
