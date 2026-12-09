package workout

// Repository is the storage the Service needs.
// It is declared here, next to its user, not next to an implementation:
// any type with these methods satisfies it, with no "implements" keyword.
type Repository interface {
	// Save stores the exercise, replacing one with the same ID (an upsert).
	Save(e Exercise) error
	// Get returns the exercise with the given ID, or an error wrapping ErrNotFound.
	Get(id string) (Exercise, error)
	// ListByGroup returns every exercise of the group, ordered by ID.
	ListByGroup(g MuscleGroup) ([]Exercise, error)
}
