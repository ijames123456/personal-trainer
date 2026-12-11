package workout

import (
	"context"
	"fmt"
	"sort"
	"sync"
)

// MemoryRepository keeps exercises in a map. Data is lost on exit.
// The mutex is needed because a server calls it from many goroutines at once.
type MemoryRepository struct {
	mu   sync.RWMutex
	byID map[string]Exercise
}

// Compile-time check that *MemoryRepository satisfies Repository.
var _ Repository = (*MemoryRepository)(nil)

// NewMemoryRepository returns an empty MemoryRepository ready to use.
func NewMemoryRepository() *MemoryRepository {
	return &MemoryRepository{byID: make(map[string]Exercise)}
}

// Save stores e under e.ID, replacing any previous value.
// It fails only when ctx is already done; the error is ctx.Err().
func (r *MemoryRepository) Save(ctx context.Context, e Exercise) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	r.byID[e.ID] = e
	return nil
}

// Create stores e unless e.ID exists; see Repository.Create.
// It returns ctx.Err() when ctx is already done.
func (r *MemoryRepository) Create(ctx context.Context, e Exercise) (Exercise, bool, error) {
	if err := ctx.Err(); err != nil {
		return Exercise{}, false, err
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if stored, ok := r.byID[e.ID]; ok {
		return stored, false, nil
	}
	r.byID[e.ID] = e
	return e, true, nil
}

// Get returns the exercise with the given id.
// When there is none, the error wraps ErrNotFound with the id for the log.
// It returns ctx.Err() when ctx is already done.
func (r *MemoryRepository) Get(ctx context.Context, id string) (Exercise, error) {
	if err := ctx.Err(); err != nil {
		return Exercise{}, err
	}
	r.mu.RLock()
	defer r.mu.RUnlock()
	e, ok := r.byID[id]
	if !ok {
		return Exercise{}, fmt.Errorf("get %q: %w", id, ErrNotFound)
	}
	return e, nil
}

// ListByGroup returns the exercises of group g ordered by ID.
// The result is a new slice, so the caller cannot change the stored data.
// It returns ctx.Err() when ctx is already done.
func (r *MemoryRepository) ListByGroup(ctx context.Context, g MuscleGroup) ([]Exercise, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]Exercise, 0)
	for _, e := range r.byID {
		if e.Group == g {
			out = append(out, e)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	return out, nil
}
