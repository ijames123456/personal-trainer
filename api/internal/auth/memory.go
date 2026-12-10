package auth

import (
	"bytes"
	"context"
	"fmt"
	"maps"
	"sync"
	"time"
)

// MemoryRepository keeps users and sessions in maps. Data is lost on exit.
type MemoryRepository struct {
	mu    sync.Mutex
	users map[string]User // by ID
	// sessions is keyed by the token hash as a string: a slice cannot be a map key.
	sessions map[string]Session
}

// Compile-time check that *MemoryRepository satisfies Repository.
var _ Repository = (*MemoryRepository)(nil)

// NewMemoryRepository returns an empty repository ready to use.
func NewMemoryRepository() *MemoryRepository {
	return &MemoryRepository{users: map[string]User{}, sessions: map[string]Session{}}
}

// lock takes the mutex unless ctx is already done. It returns the unlock
// function, or ctx.Err().
func (r *MemoryRepository) lock(ctx context.Context) (func(), error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	r.mu.Lock()
	return r.mu.Unlock, nil
}

// findByName returns the user with that name. The caller holds the mutex.
func (r *MemoryRepository) findByName(username string) (User, bool) {
	for _, u := range r.users {
		if u.Username == username {
			return u, true
		}
	}
	return User{}, false
}

// CreateUser implements Repository.
func (r *MemoryRepository) CreateUser(ctx context.Context, u User) error {
	unlock, err := r.lock(ctx)
	if err != nil {
		return err
	}
	defer unlock()
	if _, taken := r.findByName(u.Username); taken {
		return ErrUsernameTaken
	}
	r.users[u.ID] = u
	return nil
}

// UserByName implements Repository.
func (r *MemoryRepository) UserByName(ctx context.Context, username string) (User, error) {
	unlock, err := r.lock(ctx)
	if err != nil {
		return User{}, err
	}
	defer unlock()
	u, ok := r.findByName(username)
	if !ok {
		return User{}, fmt.Errorf("user by name: %w", ErrNotFound)
	}
	return u, nil
}

// UserByID implements Repository.
func (r *MemoryRepository) UserByID(ctx context.Context, id string) (User, error) {
	unlock, err := r.lock(ctx)
	if err != nil {
		return User{}, err
	}
	defer unlock()
	u, ok := r.users[id]
	if !ok {
		return User{}, fmt.Errorf("user by id: %w", ErrNotFound)
	}
	return u, nil
}

// DeleteUser implements Repository.
func (r *MemoryRepository) DeleteUser(ctx context.Context, id string) error {
	unlock, err := r.lock(ctx)
	if err != nil {
		return err
	}
	defer unlock()
	delete(r.users, id)
	r.deleteSessions(id)
	return nil
}

// deleteSessions removes the sessions of one user. The caller holds the mutex.
func (r *MemoryRepository) deleteSessions(userID string) {
	maps.DeleteFunc(r.sessions, func(_ string, s Session) bool { return s.UserID == userID })
}

// CreateSession implements Repository.
func (r *MemoryRepository) CreateSession(ctx context.Context, s Session) error {
	unlock, err := r.lock(ctx)
	if err != nil {
		return err
	}
	defer unlock()
	s.TokenHash = bytes.Clone(s.TokenHash)
	r.sessions[string(s.TokenHash)] = s
	return nil
}

// SessionByHash implements Repository.
func (r *MemoryRepository) SessionByHash(ctx context.Context, tokenHash []byte) (Session, error) {
	unlock, err := r.lock(ctx)
	if err != nil {
		return Session{}, err
	}
	defer unlock()
	s, ok := r.sessions[string(tokenHash)]
	if !ok {
		return Session{}, fmt.Errorf("session: %w", ErrNotFound)
	}
	return s, nil
}

// ExtendSession implements Repository.
func (r *MemoryRepository) ExtendSession(ctx context.Context, tokenHash []byte, expiresAt time.Time) error {
	unlock, err := r.lock(ctx)
	if err != nil {
		return err
	}
	defer unlock()
	if s, ok := r.sessions[string(tokenHash)]; ok {
		s.ExpiresAt = expiresAt
		r.sessions[string(tokenHash)] = s
	}
	return nil
}

// DeleteSession implements Repository.
func (r *MemoryRepository) DeleteSession(ctx context.Context, tokenHash []byte) error {
	unlock, err := r.lock(ctx)
	if err != nil {
		return err
	}
	defer unlock()
	delete(r.sessions, string(tokenHash))
	return nil
}

// DeleteSessionsOf implements Repository.
func (r *MemoryRepository) DeleteSessionsOf(ctx context.Context, userID string) error {
	unlock, err := r.lock(ctx)
	if err != nil {
		return err
	}
	defer unlock()
	r.deleteSessions(userID)
	return nil
}
