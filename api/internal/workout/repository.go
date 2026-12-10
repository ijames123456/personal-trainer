package workout

import "context"

// Repository is the storage the Service needs.
// It is declared here, next to its user, not next to an implementation:
// any type with these methods satisfies it, with no "implements" keyword.
// Every method takes a context first, so a cancelled request can stop the work
// (a database driver needs this in lesson 3).
type Repository interface {
	// Save stores the exercise, replacing one with the same ID (an upsert).
	Save(ctx context.Context, e Exercise) error
	// Create stores e unless its ID exists. It returns what is stored afterwards
	// and whether this call stored it. It never overwrites: use it when the ID
	// comes from a client.
	Create(ctx context.Context, e Exercise) (Exercise, bool, error)
	// Get returns the exercise with the given ID, or an error wrapping ErrNotFound.
	Get(ctx context.Context, id string) (Exercise, error)
	// ListByGroup returns every exercise of the group, ordered by ID.
	ListByGroup(ctx context.Context, g MuscleGroup) ([]Exercise, error)
}
