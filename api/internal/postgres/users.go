package postgres

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"personaltrainer/api/internal/auth"
)

// uniqueViolation is the SQLSTATE code of a broken UNIQUE constraint.
const uniqueViolation = "23505"

// AuthRepository stores users and sessions.
type AuthRepository struct {
	pool *pgxpool.Pool
}

// Compile-time check that *AuthRepository satisfies auth.Repository.
var _ auth.Repository = (*AuthRepository)(nil)

// NewAuthRepository returns a repository that uses pool.
func NewAuthRepository(pool *pgxpool.Pool) *AuthRepository {
	return &AuthRepository{pool: pool}
}

// CreateUser implements auth.Repository. A taken name gives auth.ErrUsernameTaken.
// The driver error is dropped then: its detail quotes the username.
func (r *AuthRepository) CreateUser(ctx context.Context, u auth.User) error {
	const q = "INSERT INTO users (id, username, password_hash, created_at) VALUES ($1, $2, $3, $4)"
	_, err := r.pool.Exec(ctx, q, u.ID, u.Username, u.PasswordHash, u.CreatedAt)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == uniqueViolation {
		return fmt.Errorf("create user: %w", auth.ErrUsernameTaken)
	}
	if err != nil {
		return dbError("create user", err)
	}
	return nil
}

// UserByName implements auth.Repository.
func (r *AuthRepository) UserByName(ctx context.Context, username string) (auth.User, error) {
	const q = "SELECT id, username, password_hash, created_at FROM users WHERE username = $1"
	return r.user(ctx, q, username)
}

// UserByID implements auth.Repository.
func (r *AuthRepository) UserByID(ctx context.Context, id string) (auth.User, error) {
	const q = "SELECT id, username, password_hash, created_at FROM users WHERE id = $1"
	return r.user(ctx, q, id)
}

// user runs a query that selects one user by arg. No row gives auth.ErrNotFound.
func (r *AuthRepository) user(ctx context.Context, q, arg string) (auth.User, error) {
	var u auth.User
	err := r.pool.QueryRow(ctx, q, arg).Scan(&u.ID, &u.Username, &u.PasswordHash, &u.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return auth.User{}, fmt.Errorf("get user: %w", auth.ErrNotFound)
	}
	if err != nil {
		return auth.User{}, dbError("get user", err)
	}
	return u, nil
}

// DeleteUser implements auth.Repository. Sessions and the profile go with it (CASCADE).
func (r *AuthRepository) DeleteUser(ctx context.Context, id string) error {
	return r.exec(ctx, "delete user", "DELETE FROM users WHERE id = $1", id)
}

// CreateSession implements auth.Repository.
func (r *AuthRepository) CreateSession(ctx context.Context, s auth.Session) error {
	const q = "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)"
	return r.exec(ctx, "create session", q, s.TokenHash, s.UserID, s.ExpiresAt)
}

// SessionByHash implements auth.Repository.
func (r *AuthRepository) SessionByHash(ctx context.Context, tokenHash []byte) (auth.Session, error) {
	const q = "SELECT user_id, expires_at FROM sessions WHERE token_hash = $1"
	s := auth.Session{TokenHash: tokenHash}
	err := r.pool.QueryRow(ctx, q, tokenHash).Scan(&s.UserID, &s.ExpiresAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return auth.Session{}, fmt.Errorf("get session: %w", auth.ErrNotFound)
	}
	if err != nil {
		return auth.Session{}, dbError("get session", err)
	}
	return s, nil
}

// ExtendSession implements auth.Repository.
func (r *AuthRepository) ExtendSession(ctx context.Context, tokenHash []byte, expiresAt time.Time) error {
	return r.exec(ctx, "extend session", "UPDATE sessions SET expires_at = $2 WHERE token_hash = $1", tokenHash, expiresAt)
}

// DeleteSession implements auth.Repository.
func (r *AuthRepository) DeleteSession(ctx context.Context, tokenHash []byte) error {
	return r.exec(ctx, "delete session", "DELETE FROM sessions WHERE token_hash = $1", tokenHash)
}

// DeleteSessionsOf implements auth.Repository.
func (r *AuthRepository) DeleteSessionsOf(ctx context.Context, userID string) error {
	return r.exec(ctx, "delete sessions", "DELETE FROM sessions WHERE user_id = $1", userID)
}

// exec runs a statement that returns no rows. op names it in the error; q is a
// constant with $n placeholders and args fill them.
func (r *AuthRepository) exec(ctx context.Context, op, q string, args ...any) error {
	if _, err := r.pool.Exec(ctx, q, args...); err != nil {
		return dbError(op, err)
	}
	return nil
}
