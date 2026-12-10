package postgres

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"personaltrainer/api/internal/workout"
)

// ExerciseRepository stores exercises in the exercises table.
type ExerciseRepository struct {
	pool *pgxpool.Pool
}

// Compile-time check that *ExerciseRepository satisfies workout.Repository.
var _ workout.Repository = (*ExerciseRepository)(nil)

// NewExerciseRepository returns a repository that uses pool.
// The caller owns the pool and closes it.
func NewExerciseRepository(pool *pgxpool.Pool) *ExerciseRepository {
	return &ExerciseRepository{pool: pool}
}

// exerciseRow maps one result row by column name (like Dapper's Query<T>).
// It is private: the database shape does not leak into the domain type.
type exerciseRow struct {
	ID    string `db:"id"`
	Name  string `db:"name"`
	Group string `db:"muscle_group"`
}

// toExercise converts a row to the domain type.
func (r exerciseRow) toExercise() workout.Exercise {
	return workout.Exercise{ID: r.ID, Name: r.Name, Group: workout.MuscleGroup(r.Group)}
}

// dbError wraps err with the operation name. A pgconn connect error reads
// "failed to connect to `user=... database=...`: <host details>", and the HTTP
// layer logs errors as they are, so it is replaced by the fixed ErrConnect.
// A context error inside it is kept, so the 499 path still works.
// op is the operation name; err is the driver error.
func dbError(op string, err error) error {
	var connErr *pgconn.ConnectError
	if !errors.As(err, &connErr) {
		return fmt.Errorf("%s: %w", op, err)
	}
	if cause := contextCause(err); cause != nil {
		return fmt.Errorf("%s: %w: %w", op, ErrConnect, cause)
	}
	return fmt.Errorf("%s: %w", op, ErrConnect)
}

// contextCause returns context.Canceled or context.DeadlineExceeded when err
// wraps one of them, otherwise nil.
func contextCause(err error) error {
	if errors.Is(err, context.Canceled) {
		return context.Canceled
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return context.DeadlineExceeded
	}
	return nil
}

// Save inserts e, or updates the row with the same ID (an upsert).
// Errors name the operation only: never the SQL or the values.
func (r *ExerciseRepository) Save(ctx context.Context, e workout.Exercise) error {
	const q = `INSERT INTO exercises (id, name, muscle_group) VALUES ($1, $2, $3)
		ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, muscle_group = EXCLUDED.muscle_group`
	if _, err := r.pool.Exec(ctx, q, e.ID, e.Name, string(e.Group)); err != nil {
		return dbError("save exercise", err)
	}
	return nil
}

// Create inserts e unless the ID exists; see workout.Repository. DO NOTHING
// makes "check and insert" one step, so two requests cannot both win.
func (r *ExerciseRepository) Create(ctx context.Context, e workout.Exercise) (workout.Exercise, bool, error) {
	const q = `INSERT INTO exercises (id, name, muscle_group) VALUES ($1, $2, $3)
		ON CONFLICT (id) DO NOTHING`
	tag, err := r.pool.Exec(ctx, q, e.ID, e.Name, string(e.Group))
	if err != nil {
		return workout.Exercise{}, false, dbError("create exercise", err)
	}
	if tag.RowsAffected() == 1 {
		return e, true, nil
	}
	stored, err := r.Get(ctx, e.ID)
	return stored, false, err
}

// Get returns the exercise with the given id.
// When there is no row, the error wraps workout.ErrNotFound, so the HTTP layer
// still answers 404 without knowing about SQL.
func (r *ExerciseRepository) Get(ctx context.Context, id string) (workout.Exercise, error) {
	const q = "SELECT id, name, muscle_group FROM exercises WHERE id = $1"
	rows, err := r.pool.Query(ctx, q, id)
	if err != nil {
		return workout.Exercise{}, dbError("get exercise", err)
	}
	row, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[exerciseRow])
	if errors.Is(err, pgx.ErrNoRows) {
		return workout.Exercise{}, fmt.Errorf("get %q: %w", id, workout.ErrNotFound)
	}
	if err != nil {
		return workout.Exercise{}, dbError("get exercise", err)
	}
	return row.toExercise(), nil
}

// ListByGroup returns the exercises of group g ordered by ID.
// The result is never nil, so JSON encodes an empty list as [].
func (r *ExerciseRepository) ListByGroup(ctx context.Context, g workout.MuscleGroup) ([]workout.Exercise, error) {
	const q = "SELECT id, name, muscle_group FROM exercises WHERE muscle_group = $1 ORDER BY id"
	rows, err := r.pool.Query(ctx, q, string(g))
	if err != nil {
		return nil, dbError("list exercises", err)
	}
	items, err := pgx.CollectRows(rows, pgx.RowToStructByName[exerciseRow])
	if err != nil {
		return nil, dbError("list exercises", err)
	}
	out := make([]workout.Exercise, 0, len(items))
	for _, it := range items {
		out = append(out, it.toExercise())
	}
	return out, nil
}
