package postgres

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"personaltrainer/api/internal/profile"
)

// ProfileRepository stores one body profile per user. The values are health
// data: errors name the operation only.
type ProfileRepository struct {
	pool *pgxpool.Pool
}

// Compile-time check that *ProfileRepository satisfies profile.Repository.
var _ profile.Repository = (*ProfileRepository)(nil)

// NewProfileRepository returns a repository that uses pool.
func NewProfileRepository(pool *pgxpool.Pool) *ProfileRepository {
	return &ProfileRepository{pool: pool}
}

// Get implements profile.Repository.
func (r *ProfileRepository) Get(ctx context.Context, userID string) (profile.Record, error) {
	const q = `SELECT weight_kg, height_cm, birth_year, sex, activity_level, goal, saved_at_ms
		FROM profiles WHERE user_id = $1`
	var in profile.Input
	var savedAtMs int64
	err := r.pool.QueryRow(ctx, q, userID).Scan(
		&in.WeightKg, &in.HeightCm, &in.BirthYear, &in.Sex, &in.Activity, &in.Goal, &savedAtMs)
	if errors.Is(err, pgx.ErrNoRows) {
		return profile.Record{}, fmt.Errorf("get profile: %w", profile.ErrNotFound)
	}
	if err != nil {
		return profile.Record{}, privateError("get profile", err)
	}
	p, err := profile.Restore(in)
	if err != nil {
		return profile.Record{}, fmt.Errorf("restore profile: %w", err)
	}
	return profile.Record{Profile: p, SavedAt: time.UnixMilli(savedAtMs)}, nil
}

// PutIfNewer implements profile.Repository. The WHERE of the upsert makes the
// "is it newer" check part of the write, so two devices cannot interleave.
func (r *ProfileRepository) PutIfNewer(ctx context.Context, userID string, rec profile.Record) (profile.Record, error) {
	const q = `INSERT INTO profiles
			(user_id, weight_kg, height_cm, birth_year, sex, activity_level, goal, saved_at_ms)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		ON CONFLICT (user_id) DO UPDATE SET
			weight_kg = EXCLUDED.weight_kg, height_cm = EXCLUDED.height_cm,
			birth_year = EXCLUDED.birth_year, sex = EXCLUDED.sex,
			activity_level = EXCLUDED.activity_level, goal = EXCLUDED.goal,
			saved_at_ms = EXCLUDED.saved_at_ms
		WHERE profiles.saved_at_ms < EXCLUDED.saved_at_ms`
	p := rec.Profile
	_, err := r.pool.Exec(ctx, q, userID, p.WeightKg(), p.HeightCm(), p.BirthYear(),
		string(p.Sex()), int(p.Activity()), string(p.Goal()), rec.SavedAt.UnixMilli())
	if err != nil {
		return profile.Record{}, privateError("save profile", err)
	}
	return r.Get(ctx, userID)
}

// Delete implements profile.Repository.
func (r *ProfileRepository) Delete(ctx context.Context, userID string) error {
	if _, err := r.pool.Exec(ctx, "DELETE FROM profiles WHERE user_id = $1", userID); err != nil {
		return privateError("delete profile", err)
	}
	return nil
}

// privateError is dbError for statements on health or personal data. A *pgconn.PgError can
// quote the failing row, so only its SQLSTATE code is kept.
func privateError(op string, err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return fmt.Errorf("%s: database error %s", op, pgErr.Code)
	}
	// A decoder error quotes the stored value, so it is replaced as well. The
	// syntax case is defence in depth: jsonb is already valid JSON.
	var typeErr *json.UnmarshalTypeError
	var syntaxErr *json.SyntaxError
	if errors.As(err, &typeErr) || errors.As(err, &syntaxErr) {
		return fmt.Errorf("%s: cannot decode stored row", op)
	}
	return dbError(op, err)
}
