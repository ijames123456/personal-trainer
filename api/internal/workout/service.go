package workout

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"strings"
)

// idPrefix starts every exercise ID; idHexLength is the number of hex digits after it (128 bits).
const (
	idPrefix    = "e_"
	idHexLength = 32
)

// Service holds the use cases and business rules. It depends on the
// Repository interface only, never on a concrete store.
type Service struct {
	repo Repository
}

// NewService returns a Service that stores data in repo.
// Dependencies are passed by hand: Go has no DI container.
func NewService(repo Repository) *Service {
	return &Service{repo: repo}
}

// Add creates an exercise. It trims name, validates the result, and assigns
// the ID itself, so a caller can never choose or overwrite an ID.
// ctx carries cancellation from the caller down to the repository.
// It returns the stored exercise, or a *ValidationError when a rule is broken.
func (s *Service) Add(ctx context.Context, name string, group MuscleGroup) (Exercise, error) {
	e := Exercise{ID: newID(), Name: strings.TrimSpace(name), Group: group}
	if err := e.Validate(); err != nil {
		return Exercise{}, err
	}
	if err := s.repo.Save(ctx, e); err != nil {
		return Exercise{}, fmt.Errorf("add exercise: %w", err)
	}
	return e, nil
}

// AddWithID creates an exercise under an ID the client made, so that sending
// the same request again does not make a second exercise. Exercises are shared
// by all users, so it only inserts: an ID in use for other content is
// ErrConflict. created is false for a repeat of an earlier request.
// A broken rule is a *ValidationError.
func (s *Service) AddWithID(ctx context.Context, id, name string, group MuscleGroup) (e Exercise, created bool, err error) {
	e = Exercise{ID: id, Name: strings.TrimSpace(name), Group: group}
	if !validID(id) {
		return Exercise{}, false, &ValidationError{Field: "id", Message: "is not a valid exercise ID"}
	}
	if err := e.Validate(); err != nil {
		return Exercise{}, false, err
	}
	stored, created, err := s.repo.Create(ctx, e)
	if err != nil {
		return Exercise{}, false, fmt.Errorf("add exercise: %w", err)
	}
	if stored != e {
		return Exercise{}, false, fmt.Errorf("add exercise: %w", ErrConflict)
	}
	return stored, created, nil
}

// Get returns the exercise with the given id, or an error wrapping ErrNotFound.
// A malformed id is a *ValidationError, so the repository never sees it and it
// is never copied into an error message. ctx carries cancellation to the repository.
func (s *Service) Get(ctx context.Context, id string) (Exercise, error) {
	if !validID(id) {
		return Exercise{}, &ValidationError{Field: "id", Message: "is not a valid exercise ID"}
	}
	return s.repo.Get(ctx, id)
}

// ListByGroup returns the exercises of group g ordered by ID.
// An unknown group is a *ValidationError, not an empty list: a typo should be visible.
// ctx carries cancellation to the repository.
func (s *Service) ListByGroup(ctx context.Context, g MuscleGroup) ([]Exercise, error) {
	if err := validateGroup(g); err != nil {
		return nil, err
	}
	return s.repo.ListByGroup(ctx, g)
}

// newID returns "e_" followed by 128 random bits in lower-case hex.
// Since Go 1.24 crypto/rand.Read never returns an error: if the operating
// system cannot give random bytes the program stops. go.mod requires 1.25, so
// the error result is ignored on purpose.
func newID() string {
	var b [idHexLength / 2]byte
	_, _ = rand.Read(b[:])
	return idPrefix + hex.EncodeToString(b[:])
}

// validID reports whether id has the shape newID produces:
// the prefix followed by exactly idHexLength lower-case hex digits.
func validID(id string) bool {
	rest, ok := strings.CutPrefix(id, idPrefix)
	if !ok || len(rest) != idHexLength {
		return false
	}
	_, err := hex.DecodeString(rest)
	return err == nil && rest == strings.ToLower(rest)
}
