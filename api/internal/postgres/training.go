package postgres

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"personaltrainer/api/internal/workout"
)

// errRowGone means a row vanished between two statements: only an account
// deletion at that moment can cause it.
var errRowGone = errors.New("training row disappeared")

// TrainingRepository stores workouts and programs, one jsonb document each.
// They are personal data: errors name the operation only (privateError).
type TrainingRepository struct {
	pool *pgxpool.Pool
}

// Compile-time check that *TrainingRepository satisfies workout.TrainingRepository.
var _ workout.TrainingRepository = (*TrainingRepository)(nil)

// NewTrainingRepository returns a repository that uses pool.
func NewTrainingRepository(pool *pgxpool.Pool) *TrainingRepository {
	return &TrainingRepository{pool: pool}
}

// collect runs the query q of one column and scans every row into a T. pgx
// decodes a jsonb column into a struct by itself. op names the operation in an
// error; args fill the placeholders. The result is never nil.
func collect[T any](ctx context.Context, pool *pgxpool.Pool, op, q string, args ...any) ([]T, error) {
	rows, err := pool.Query(ctx, q, args...)
	if err != nil {
		return nil, privateError(op, err)
	}
	out, err := pgx.CollectRows(rows, pgx.RowTo[T])
	if err != nil {
		return nil, privateError(op, err)
	}
	if out == nil {
		out = []T{}
	}
	return out, nil
}

// WorkoutIDs implements workout.TrainingRepository.
func (r *TrainingRepository) WorkoutIDs(ctx context.Context, userID string) ([]string, error) {
	const q = "SELECT id FROM workouts WHERE user_id = $1 ORDER BY id"
	return collect[string](ctx, r.pool, "list workouts", q, userID)
}

// Workouts implements workout.TrainingRepository. = ANY($2) takes the whole
// list as one parameter, so the SQL text never depends on the input.
func (r *TrainingRepository) Workouts(ctx context.Context, userID string, ids []string) ([]workout.Workout, error) {
	const q = "SELECT body FROM workouts WHERE user_id = $1 AND id = ANY($2) ORDER BY id"
	return collect[workout.Workout](ctx, r.pool, "get workouts", q, userID, ids)
}

// CreateWorkout implements workout.TrainingRepository.
func (r *TrainingRepository) CreateWorkout(ctx context.Context, userID string, w workout.Workout) (workout.Workout, bool, error) {
	const q = `INSERT INTO workouts (user_id, id, started_at_ms, finished_at_ms, body)
		VALUES ($1, $2, $3, $4, $5) ON CONFLICT (user_id, id) DO NOTHING`
	tag, err := r.pool.Exec(ctx, q, userID, w.ID, w.StartedAt, w.FinishedAt, w)
	if err != nil {
		return workout.Workout{}, false, privateError("create workout", err)
	}
	if tag.RowsAffected() == 1 {
		return w, true, nil
	}
	stored, err := r.Workouts(ctx, userID, []string{w.ID})
	if err != nil {
		return workout.Workout{}, false, err
	}
	if len(stored) == 0 {
		return workout.Workout{}, false, fmt.Errorf("create workout: %w", errRowGone)
	}
	return stored[0], false, nil
}

// Programs implements workout.TrainingRepository.
func (r *TrainingRepository) Programs(ctx context.Context, userID string) ([]workout.Program, error) {
	const q = "SELECT body FROM programs WHERE user_id = $1 ORDER BY id"
	return collect[workout.Program](ctx, r.pool, "list programs", q, userID)
}

// PutProgramIfNewer implements workout.TrainingRepository. The WHERE of the
// upsert makes the "is it newer" check part of the write.
func (r *TrainingRepository) PutProgramIfNewer(ctx context.Context, userID string, p workout.Program) (workout.Program, error) {
	const q = `INSERT INTO programs (user_id, id, body, updated_at_ms) VALUES ($1, $2, $3, $4)
		ON CONFLICT (user_id, id) DO UPDATE SET body = EXCLUDED.body, updated_at_ms = EXCLUDED.updated_at_ms
		WHERE programs.updated_at_ms < EXCLUDED.updated_at_ms`
	if _, err := r.pool.Exec(ctx, q, userID, p.ID, p, p.UpdatedAt); err != nil {
		return workout.Program{}, privateError("save program", err)
	}
	const read = "SELECT body FROM programs WHERE user_id = $1 AND id = $2"
	var stored workout.Program
	err := r.pool.QueryRow(ctx, read, userID, p.ID).Scan(&stored)
	if errors.Is(err, pgx.ErrNoRows) {
		return workout.Program{}, fmt.Errorf("save program: %w", errRowGone)
	}
	if err != nil {
		return workout.Program{}, privateError("save program", err)
	}
	return stored, nil
}

// DeleteTraining implements workout.TrainingRepository.
func (r *TrainingRepository) DeleteTraining(ctx context.Context, userID string) error {
	if _, err := r.pool.Exec(ctx, "DELETE FROM workouts WHERE user_id = $1", userID); err != nil {
		return privateError("delete workouts", err)
	}
	if _, err := r.pool.Exec(ctx, "DELETE FROM programs WHERE user_id = $1", userID); err != nil {
		return privateError("delete programs", err)
	}
	return nil
}
