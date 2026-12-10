// Package auth owns users, passwords and sessions. It knows nothing about HTTP
// or the database: the caller passes tokens in and out as plain strings.
package auth

import (
	"errors"
	"fmt"
	"strings"
	"time"
)

// The bounds below are inclusive.
const (
	// MinUsernameLen and MaxUsernameLen bound the login name, in bytes (ASCII only).
	MinUsernameLen = 3
	MaxUsernameLen = 32
	// MinPasswordBytes follows NIST SP 800-63B: length matters, composition rules do not.
	MinPasswordBytes = 12
	// MaxPasswordBytes only stops absurd input; it is far above any real passphrase.
	MaxPasswordBytes = 128
)

// User is an account. PasswordHash is a PHC string, never the password.
type User struct {
	ID           string
	Username     string
	PasswordHash string
	CreatedAt    time.Time
}

// ValidationError says which field broke a rule. The message never contains
// the rejected value: a password must not travel back in an answer or a log.
type ValidationError struct {
	Field   string
	Message string
}

// Error implements the error interface.
// It returns "validation failed: <field> <message>".
func (e *ValidationError) Error() string {
	return "validation failed: " + e.Field + " " + e.Message
}

// Errors the caller can match with errors.Is.
var (
	// ErrNotFound means there is no such user or session.
	ErrNotFound = errors.New("not found")
	// ErrUsernameTaken means another account already has the name.
	ErrUsernameTaken = errors.New("username taken")
	// ErrBadCredentials covers both an unknown name and a wrong password, so an
	// attacker cannot tell which usernames exist.
	ErrBadCredentials = errors.New("wrong username or password")
	// ErrUnauthorized means there is no valid session.
	ErrUnauthorized = errors.New("not signed in")
)

// normalizeUsername lower-cases name and removes surrounding spaces, so
// "Ann " and "ann" are one account. It returns the normalized name.
func normalizeUsername(name string) string {
	return strings.ToLower(strings.TrimSpace(name))
}

// checkUsername validates a normalized name. It returns nil or a *ValidationError.
func checkUsername(name string) error {
	ok := len(name) >= MinUsernameLen && len(name) <= MaxUsernameLen &&
		strings.IndexFunc(name, isForbiddenInUsername) < 0
	if ok {
		return nil
	}
	return &ValidationError{Field: "username", Message: fmt.Sprintf(
		"must be %d to %d characters: a-z, 0-9, dot, dash or underscore", MinUsernameLen, MaxUsernameLen)}
}

// isForbiddenInUsername reports whether r may not appear in a username.
func isForbiddenInUsername(r rune) bool {
	switch {
	case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
		return false
	default:
		return r != '.' && r != '-' && r != '_'
	}
}

// checkPassword validates the length in bytes. It returns nil or a *ValidationError.
func checkPassword(password string) error {
	if len(password) >= MinPasswordBytes && len(password) <= MaxPasswordBytes {
		return nil
	}
	return &ValidationError{Field: "password", Message: fmt.Sprintf(
		"must be %d to %d bytes", MinPasswordBytes, MaxPasswordBytes)}
}
