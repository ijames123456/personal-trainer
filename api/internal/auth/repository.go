package auth

import (
	"context"
	"time"
)

// Session is one signed-in browser.
type Session struct {
	TokenHash []byte
	UserID    string
	ExpiresAt time.Time
}

// Repository is the storage the Service needs. It is declared next to its user.
type Repository interface {
	// CreateUser stores u, or returns an error wrapping ErrUsernameTaken.
	CreateUser(ctx context.Context, u User) error
	// UserByName returns the user with that normalized name, or ErrNotFound.
	UserByName(ctx context.Context, username string) (User, error)
	// UserByID returns the user, or ErrNotFound.
	UserByID(ctx context.Context, id string) (User, error)
	// DeleteUser removes the user and every session of the user. A missing user is no error.
	DeleteUser(ctx context.Context, id string) error
	// CreateSession stores s.
	CreateSession(ctx context.Context, s Session) error
	// SessionByHash returns the session, expired or not, or ErrNotFound.
	SessionByHash(ctx context.Context, tokenHash []byte) (Session, error)
	// ExtendSession moves the expiry of a session. A missing session is no error.
	ExtendSession(ctx context.Context, tokenHash []byte, expiresAt time.Time) error
	// DeleteSession removes one session. A missing session is no error.
	DeleteSession(ctx context.Context, tokenHash []byte) error
	// DeleteSessionsOf removes every session of the user.
	DeleteSessionsOf(ctx context.Context, userID string) error
}
