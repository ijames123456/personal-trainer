// Package workout holds the training domain: exercises, their rules and use cases.
// It knows nothing about HTTP or the database.
package workout

import (
	"errors"
	"fmt"
	"strings"
	"unicode"
	"unicode/utf8"
)

// MuscleGroup is the main muscle group an exercise trains.
type MuscleGroup string

// The muscle groups the app knows. Anything else is refused by Validate.
const (
	Chest     MuscleGroup = "chest"
	Back      MuscleGroup = "back"
	Legs      MuscleGroup = "legs"
	Shoulders MuscleGroup = "shoulders"
	Arms      MuscleGroup = "arms"
	Core      MuscleGroup = "core"
)

// maxNameLength counts runes (Unicode code points), not bytes. A Thai vowel or
// tone mark is its own rune, so "กี่" counts as 3, not 1.
const maxNameLength = 100

// knownGroups is a Set-like map: it is only used for membership checks.
var knownGroups = map[MuscleGroup]struct{}{
	Chest: {}, Back: {}, Legs: {}, Shoulders: {}, Arms: {}, Core: {},
}

// ErrNotFound is the sentinel returned when an exercise does not exist.
// Callers compare it with errors.Is, so wrapping it keeps the check working.
var ErrNotFound = errors.New("exercise not found")

// ValidationError says which field broke a rule. It is a custom error type:
// callers find it with errors.As and can read Field.
type ValidationError struct {
	Field   string
	Message string
}

// Error implements the error interface.
// It returns the message in the form "validation failed: <field> <message>".
func (e *ValidationError) Error() string {
	return "validation failed: " + e.Field + " " + e.Message
}

// Exercise is one movement the user can train, such as a squat.
type Exercise struct {
	ID    string
	Name  string
	Group MuscleGroup
}

// Validate checks the domain rules for an exercise.
// It trims the name before checking, so it gives the same answer with or
// without Service.Add. It returns nil when the exercise is valid, otherwise a *ValidationError.
func (e Exercise) Validate() error {
	if err := validateName(strings.TrimSpace(e.Name)); err != nil {
		return err
	}
	return validateGroup(e.Group)
}

// validateName checks an already trimmed name: not blank, valid UTF-8, at most
// maxNameLength runes, no control characters (newline, NUL and similar).
// It returns a *ValidationError for the first rule that fails, otherwise nil.
func validateName(name string) error {
	if name == "" {
		return &ValidationError{Field: "name", Message: "must not be blank"}
	}
	if !utf8.ValidString(name) {
		return &ValidationError{Field: "name", Message: "must be valid UTF-8"}
	}
	if utf8.RuneCountInString(name) > maxNameLength {
		return &ValidationError{Field: "name", Message: fmt.Sprintf("must be at most %d characters", maxNameLength)}
	}
	if strings.ContainsFunc(name, unicode.IsControl) {
		return &ValidationError{Field: "name", Message: "must not contain control characters"}
	}
	return nil
}

// validateGroup returns a *ValidationError when g is not a known muscle group, otherwise nil.
func validateGroup(g MuscleGroup) error {
	if _, ok := knownGroups[g]; !ok {
		return &ValidationError{Field: "group", Message: "must be one of the known muscle groups"}
	}
	return nil
}
