// Package workout holds the training domain: exercises, their rules and use cases.
// It knows nothing about HTTP or the database.
package workout

import (
	"errors"
	"strings"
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

// maxNameLength counts characters (runes), not bytes, so Thai names are not cut short.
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
// It returns nil when the exercise is valid, otherwise a *ValidationError.
func (e Exercise) Validate() error {
	if strings.TrimSpace(e.Name) == "" {
		return &ValidationError{Field: "name", Message: "must not be blank"}
	}
	if utf8.RuneCountInString(e.Name) > maxNameLength {
		return &ValidationError{Field: "name", Message: "must be at most 100 characters"}
	}
	return validateGroup(e.Group)
}

// validateGroup returns a *ValidationError when g is not a known muscle group, otherwise nil.
func validateGroup(g MuscleGroup) error {
	if _, ok := knownGroups[g]; !ok {
		return &ValidationError{Field: "group", Message: "must be one of the known muscle groups"}
	}
	return nil
}
