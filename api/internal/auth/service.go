package auth

import (
	"context"
	"errors"
	"fmt"
	"time"
)

// SessionTTL is how long a session lives after it was last extended.
const SessionTTL = 30 * 24 * time.Hour

// extendAfter limits the writes: the expiry moves at most once a day.
const extendAfter = 24 * time.Hour

// Service holds the account use cases.
type Service struct {
	repo   Repository
	hasher *Hasher
	// now is the clock, injected so a test can move time.
	now func() time.Time
}

// NewService returns a Service. repo stores the data, hasher hashes the
// passwords and now is the clock (time.Now in the server).
func NewService(repo Repository, hasher *Hasher, now func() time.Time) *Service {
	return &Service{repo: repo, hasher: hasher, now: now}
}

// SignUp creates an account and signs it in. It returns the user and a new
// session token, or the joined *ValidationErrors, or ErrUsernameTaken.
func (s *Service) SignUp(ctx context.Context, username, password string) (User, string, error) {
	name := normalizeUsername(username)
	if err := errors.Join(checkUsername(name), checkPassword(password)); err != nil {
		return User{}, "", err
	}
	hash, err := s.hasher.Hash(ctx, password)
	if err != nil {
		return User{}, "", fmt.Errorf("hash password: %w", err)
	}
	u := User{ID: newUserID(), Username: name, PasswordHash: hash, CreatedAt: s.now()}
	if err := s.repo.CreateUser(ctx, u); err != nil {
		return User{}, "", fmt.Errorf("create user: %w", err)
	}
	return s.startSession(ctx, u)
}

// Login checks the password and starts a session. It returns the user and the
// token, or ErrBadCredentials.
func (s *Service) Login(ctx context.Context, username, password string) (User, string, error) {
	// Too long to be anybody's password: refuse before spending memory on it.
	if len(password) > MaxPasswordBytes {
		return User{}, "", ErrBadCredentials
	}
	u, err := s.repo.UserByName(ctx, normalizeUsername(username))
	if errors.Is(err, ErrNotFound) {
		return s.rejectUnknown(ctx, password)
	}
	if err != nil {
		return User{}, "", fmt.Errorf("find user: %w", err)
	}
	if err := s.CheckPassword(ctx, u, password); err != nil {
		return User{}, "", err
	}
	return s.startSession(ctx, u)
}

// rejectUnknown hashes anyway before it answers ErrBadCredentials, so an
// unknown name takes as long as a wrong password.
func (s *Service) rejectUnknown(ctx context.Context, password string) (User, string, error) {
	if _, err := s.hasher.Hash(ctx, password); err != nil {
		return User{}, "", fmt.Errorf("hash password: %w", err)
	}
	return User{}, "", ErrBadCredentials
}

// CheckPassword confirms the password of u, at login and again before a
// dangerous action. It returns nil, ErrBadCredentials or the error of the check.
func (s *Service) CheckPassword(ctx context.Context, u User, password string) error {
	if len(password) > MaxPasswordBytes {
		return ErrBadCredentials
	}
	ok, err := s.hasher.Verify(ctx, password, u.PasswordHash)
	if err != nil {
		return fmt.Errorf("verify password: %w", err)
	}
	if !ok {
		return ErrBadCredentials
	}
	return nil
}

// startSession stores a new session for u and returns u with the raw token.
func (s *Service) startSession(ctx context.Context, u User) (User, string, error) {
	token := newToken()
	session := Session{TokenHash: hashToken(token), UserID: u.ID, ExpiresAt: s.now().Add(SessionTTL)}
	if err := s.repo.CreateSession(ctx, session); err != nil {
		return User{}, "", fmt.Errorf("create session: %w", err)
	}
	return u, token, nil
}

// Authenticate returns the user of a session token. extended is true when the
// expiry moved, so the caller should send the cookie again. A missing, unknown
// or expired token gives ErrUnauthorized.
func (s *Service) Authenticate(ctx context.Context, token string) (u User, extended bool, err error) {
	if token == "" {
		return User{}, false, ErrUnauthorized
	}
	hash := hashToken(token)
	session, err := s.repo.SessionByHash(ctx, hash)
	if errors.Is(err, ErrNotFound) {
		return User{}, false, ErrUnauthorized
	}
	if err != nil {
		return User{}, false, fmt.Errorf("find session: %w", err)
	}
	if !s.now().Before(session.ExpiresAt) {
		return User{}, false, s.expire(ctx, hash)
	}
	u, err = s.repo.UserByID(ctx, session.UserID)
	if errors.Is(err, ErrNotFound) {
		return User{}, false, ErrUnauthorized
	}
	if err != nil {
		return User{}, false, fmt.Errorf("find user: %w", err)
	}
	extended, err = s.slide(ctx, session)
	if err != nil {
		return User{}, false, err
	}
	return u, extended, nil
}

// slide moves the expiry of a used session forward, at most once a day.
// It reports whether it did.
func (s *Service) slide(ctx context.Context, session Session) (bool, error) {
	now := s.now()
	if session.ExpiresAt.Sub(now) > SessionTTL-extendAfter {
		return false, nil
	}
	if err := s.repo.ExtendSession(ctx, session.TokenHash, now.Add(SessionTTL)); err != nil {
		return false, fmt.Errorf("extend session: %w", err)
	}
	return true, nil
}

// expire removes an expired session. It returns ErrUnauthorized, or the error
// of the removal.
func (s *Service) expire(ctx context.Context, tokenHash []byte) error {
	if err := s.repo.DeleteSession(ctx, tokenHash); err != nil {
		return fmt.Errorf("delete expired session: %w", err)
	}
	return ErrUnauthorized
}

// Logout ends the session of token. An unknown or empty token is no error.
func (s *Service) Logout(ctx context.Context, token string) error {
	if token == "" {
		return nil
	}
	return s.repo.DeleteSession(ctx, hashToken(token))
}

// LogoutAll ends every session of the user, on every device.
func (s *Service) LogoutAll(ctx context.Context, userID string) error {
	return s.repo.DeleteSessionsOf(ctx, userID)
}

// DeleteUser removes the account and its sessions.
func (s *Service) DeleteUser(ctx context.Context, userID string) error {
	return s.repo.DeleteUser(ctx, userID)
}
