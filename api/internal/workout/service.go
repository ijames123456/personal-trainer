package workout

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"strings"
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
// It returns the stored exercise, or a *ValidationError when a rule is broken.
func (s *Service) Add(name string, group MuscleGroup) (Exercise, error) {
	id, err := newID()
	if err != nil {
		return Exercise{}, fmt.Errorf("add exercise: %w", err)
	}
	e := Exercise{ID: id, Name: strings.TrimSpace(name), Group: group}
	if err := e.Validate(); err != nil {
		return Exercise{}, err
	}
	if err := s.repo.Save(e); err != nil {
		return Exercise{}, fmt.Errorf("add exercise: %w", err)
	}
	return e, nil
}

// Get returns the exercise with the given id, or an error wrapping ErrNotFound.
func (s *Service) Get(id string) (Exercise, error) {
	return s.repo.Get(id)
}

// ListByGroup returns the exercises of group g ordered by ID.
// An unknown group is a *ValidationError, not an empty list: a typo should be visible.
func (s *Service) ListByGroup(g MuscleGroup) ([]Exercise, error) {
	if err := validateGroup(g); err != nil {
		return nil, err
	}
	return s.repo.ListByGroup(g)
}

// newID returns "e_" followed by 128 random bits in hex.
// It returns an error only when the operating system cannot give random bytes.
func newID() (string, error) {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", err
	}
	return "e_" + hex.EncodeToString(b[:]), nil
}
