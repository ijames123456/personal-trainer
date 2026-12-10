package postgres

import (
	"context"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"fmt"
	"io/fs"
	"sort"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// migrationFiles holds the .sql files inside the binary, so the program needs
// no files next to it at run time (like an embedded resource in .NET).
//
//go:embed migrations/*.sql
var migrationFiles embed.FS

// migrationLockKey is the advisory-lock key: two runners at the same time wait
// for each other instead of applying the same file twice.
const migrationLockKey = 7243001

// migration is one SQL file: version is the file name, sum its SHA-256.
type migration struct {
	version string
	sql     string
	sum     string
}

// Migrate applies every embedded migration that is not applied yet, in file
// name order, all in one transaction. Migrations are forward-only: a file that
// was applied and has changed since makes Migrate fail, so the fix is always a
// new file. pool is the connection pool; ctx can cancel the work.
func Migrate(ctx context.Context, pool *pgxpool.Pool) error {
	sub, err := fs.Sub(migrationFiles, "migrations")
	if err != nil {
		return fmt.Errorf("open embedded migrations: %w", err)
	}
	return migrate(ctx, pool, sub)
}

// migrate is Migrate with the file system as an argument, so a test can pass
// its own files. fsys holds *.sql files at its root.
func migrate(ctx context.Context, pool *pgxpool.Pool, fsys fs.FS) error {
	files, err := loadMigrations(fsys)
	if err != nil {
		return err
	}
	return pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
		return applyAll(ctx, tx, files)
	})
}

// Pending returns how many embedded migrations are not applied on pool yet. It
// only reads. A file that changed after it was applied is an error, as in
// Migrate. ctx can cancel the work.
func Pending(ctx context.Context, pool *pgxpool.Pool) (int, error) {
	sub, err := fs.Sub(migrationFiles, "migrations")
	if err != nil {
		return 0, fmt.Errorf("open embedded migrations: %w", err)
	}
	files, err := loadMigrations(sub)
	if err != nil {
		return 0, err
	}
	var applied map[string]string
	err = pgx.BeginTxFunc(ctx, pool, pgx.TxOptions{AccessMode: pgx.ReadOnly}, func(tx pgx.Tx) error {
		applied, err = readApplied(ctx, tx)
		return err
	})
	if err != nil {
		return 0, dbError("check migrations", err)
	}
	return countPending(files, applied)
}

// readApplied is appliedChecksums for a database that may never have been
// migrated: without the bookkeeping table it returns an empty map. tx is the
// open transaction.
func readApplied(ctx context.Context, tx pgx.Tx) (map[string]string, error) {
	var exists bool
	if err := tx.QueryRow(ctx, "SELECT to_regclass('schema_migrations') IS NOT NULL").Scan(&exists); err != nil {
		return nil, fmt.Errorf("look for schema_migrations: %w", err)
	}
	if !exists {
		return map[string]string{}, nil
	}
	return appliedChecksums(ctx, tx)
}

// countPending returns how many of files are missing from applied (version ->
// checksum), or an error when an applied one has changed. An applied version
// that is not in files is ignored on purpose: after a rollback to an older
// build, that build must still start on the newer schema.
func countPending(files []migration, applied map[string]string) (int, error) {
	pending := 0
	for _, m := range files {
		sum, ok := applied[m.version]
		if !ok {
			pending++
			continue
		}
		if sum != m.sum {
			return 0, fmt.Errorf("migration %s changed after it was applied", m.version)
		}
	}
	return pending, nil
}

// applyAll runs inside the migration transaction: it takes the lock, makes sure
// the bookkeeping table exists, then checks or applies each file.
// tx is the open transaction; files are sorted by version.
func applyAll(ctx context.Context, tx pgx.Tx, files []migration) error {
	if _, err := tx.Exec(ctx, "SELECT pg_advisory_xact_lock($1)", migrationLockKey); err != nil {
		return fmt.Errorf("lock migrations: %w", err)
	}
	const createTable = `CREATE TABLE IF NOT EXISTS schema_migrations (
		version    text PRIMARY KEY,
		checksum   text NOT NULL,
		applied_at timestamptz NOT NULL DEFAULT now())`
	if _, err := tx.Exec(ctx, createTable); err != nil {
		return fmt.Errorf("create schema_migrations: %w", err)
	}
	applied, err := appliedChecksums(ctx, tx)
	if err != nil {
		return err
	}
	for _, m := range files {
		if err := applyOne(ctx, tx, m, applied); err != nil {
			return err
		}
	}
	return nil
}

// appliedChecksums returns version -> checksum for every applied migration.
func appliedChecksums(ctx context.Context, tx pgx.Tx) (map[string]string, error) {
	rows, err := tx.Query(ctx, "SELECT version, checksum FROM schema_migrations")
	if err != nil {
		return nil, fmt.Errorf("read schema_migrations: %w", err)
	}
	defer rows.Close()
	out := make(map[string]string)
	for rows.Next() {
		var version, sum string
		if err := rows.Scan(&version, &sum); err != nil {
			return nil, fmt.Errorf("scan schema_migrations: %w", err)
		}
		out[version] = sum
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read schema_migrations: %w", err)
	}
	return out, nil
}

// applyOne skips m when it is already applied (after checking that it did not
// change), or runs it and records it. applied is version -> checksum.
// Errors name the file only; they never include the SQL.
func applyOne(ctx context.Context, tx pgx.Tx, m migration, applied map[string]string) error {
	if sum, ok := applied[m.version]; ok {
		if sum != m.sum {
			return fmt.Errorf("migration %s changed after it was applied; add a new file instead", m.version)
		}
		return nil
	}
	// No arguments: pgx then uses the simple protocol, which allows a file
	// with several statements.
	if _, err := tx.Exec(ctx, m.sql); err != nil {
		return fmt.Errorf("apply migration %s: %w", m.version, err)
	}
	const record = "INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)"
	if _, err := tx.Exec(ctx, record, m.version, m.sum); err != nil {
		return fmt.Errorf("record migration %s: %w", m.version, err)
	}
	return nil
}

// loadMigrations reads every *.sql file at the root of fsys, sorted by name.
func loadMigrations(fsys fs.FS) ([]migration, error) {
	names, err := fs.Glob(fsys, "*.sql")
	if err != nil {
		return nil, fmt.Errorf("list migrations: %w", err)
	}
	sort.Strings(names)
	out := make([]migration, 0, len(names))
	for _, name := range names {
		data, err := fs.ReadFile(fsys, name)
		if err != nil {
			return nil, fmt.Errorf("read migration %s: %w", name, err)
		}
		out = append(out, migration{version: strings.TrimSuffix(name, ".sql"), sql: string(data), sum: checksum(data)})
	}
	return out, nil
}

// checksum returns the hex SHA-256 of data.
func checksum(data []byte) string {
	h := sha256.Sum256(data)
	return hex.EncodeToString(h[:])
}
