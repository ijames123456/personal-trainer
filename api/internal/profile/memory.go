package profile

import (
	"context"
	"fmt"
	"sync"
)

// MemoryRepository keeps profiles in a map. Data is lost on exit.
type MemoryRepository struct {
	mu     sync.Mutex
	byUser map[string]Record
}

// Compile-time check that *MemoryRepository satisfies Repository.
var _ Repository = (*MemoryRepository)(nil)

// NewMemoryRepository returns an empty repository ready to use.
func NewMemoryRepository() *MemoryRepository {
	return &MemoryRepository{byUser: map[string]Record{}}
}

// Get implements Repository.
func (r *MemoryRepository) Get(ctx context.Context, userID string) (Record, error) {
	if err := ctx.Err(); err != nil {
		return Record{}, err
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	rec, ok := r.byUser[userID]
	if !ok {
		return Record{}, fmt.Errorf("get: %w", ErrNotFound)
	}
	return rec, nil
}

// PutIfNewer implements Repository.
func (r *MemoryRepository) PutIfNewer(ctx context.Context, userID string, rec Record) (Record, error) {
	if err := ctx.Err(); err != nil {
		return Record{}, err
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if old, ok := r.byUser[userID]; ok && !rec.SavedAt.After(old.SavedAt) {
		return old, nil
	}
	r.byUser[userID] = rec
	return rec, nil
}

// Delete implements Repository.
func (r *MemoryRepository) Delete(ctx context.Context, userID string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	delete(r.byUser, userID)
	return nil
}
