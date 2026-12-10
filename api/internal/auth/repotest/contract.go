// Package repotest holds the contract every auth.Repository must satisfy.
package repotest

import (
	"bytes"
	"context"
	"errors"
	"testing"
	"time"

	"personaltrainer/api/internal/auth"
)

// Run checks the behaviour of a repository. t is the test handle; newRepo must
// return an empty repository each time.
func Run(t *testing.T, newRepo func(t *testing.T) auth.Repository) {
	t.Helper()
	t.Run("users", func(t *testing.T) { checkUsers(t, newRepo(t)) })
	t.Run("sessions", func(t *testing.T) { checkSessions(t, newRepo(t)) })
	t.Run("delete user removes sessions", func(t *testing.T) { checkDeleteUser(t, newRepo(t)) })
}

// user returns a synthetic user whose ID ends in the digit n, with the given name.
func user(n, name string) auth.User {
	return auth.User{
		ID:           "u_0000000000000000000000000000000" + n,
		Username:     name,
		PasswordHash: "hash-" + n,
		CreatedAt:    time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC),
	}
}

// mustCreate stores u or fails the test t.
func mustCreate(t *testing.T, repo auth.Repository, u auth.User) {
	t.Helper()
	if err := repo.CreateUser(context.Background(), u); err != nil {
		t.Fatal(err)
	}
}

// mustSession stores a session of userID under hash or fails the test t.
func mustSession(t *testing.T, repo auth.Repository, hash []byte, userID string) {
	t.Helper()
	s := auth.Session{TokenHash: hash, UserID: userID, ExpiresAt: time.Date(2030, 1, 1, 0, 0, 0, 0, time.UTC)}
	if err := repo.CreateSession(context.Background(), s); err != nil {
		t.Fatal(err)
	}
}

// wantMissing fails t unless the session under hash is gone.
func wantMissing(t *testing.T, repo auth.Repository, hash []byte) {
	t.Helper()
	if _, err := repo.SessionByHash(context.Background(), hash); !errors.Is(err, auth.ErrNotFound) {
		t.Fatalf("want ErrNotFound, got %v", err)
	}
}

// wantUser fails t unless got (with err) is the user want.
func wantUser(t *testing.T, got auth.User, err error, want auth.User) {
	t.Helper()
	if err != nil || got.ID != want.ID || got.Username != want.Username ||
		got.PasswordHash != want.PasswordHash || !got.CreatedAt.Equal(want.CreatedAt) {
		t.Fatalf("want %+v, got %+v %v", want, got, err)
	}
}

// checkUsers covers create, lookup and the unique name.
func checkUsers(t *testing.T, repo auth.Repository) {
	ctx := context.Background()
	u := user("1", "ann")
	mustCreate(t, repo, u)
	if err := repo.CreateUser(ctx, user("2", "ann")); !errors.Is(err, auth.ErrUsernameTaken) {
		t.Fatalf("want ErrUsernameTaken, got %v", err)
	}
	got, err := repo.UserByName(ctx, "ann")
	wantUser(t, got, err, u)
	got, err = repo.UserByID(ctx, u.ID)
	wantUser(t, got, err, u)
	if _, err := repo.UserByName(ctx, "bob"); !errors.Is(err, auth.ErrNotFound) {
		t.Fatalf("want ErrNotFound, got %v", err)
	}
}

// checkSessions covers create, extend and the two ways to delete.
func checkSessions(t *testing.T, repo auth.Repository) {
	ctx := context.Background()
	ann, bob := user("1", "ann"), user("2", "bob")
	mustCreate(t, repo, ann)
	mustCreate(t, repo, bob)
	first, second, other := []byte("first"), []byte("second"), []byte("other")
	mustSession(t, repo, first, ann.ID)
	mustSession(t, repo, second, ann.ID)
	mustSession(t, repo, other, bob.ID)

	later := time.Date(2031, 1, 1, 0, 0, 0, 0, time.UTC)
	if err := repo.ExtendSession(ctx, first, later); err != nil {
		t.Fatal(err)
	}
	got, err := repo.SessionByHash(ctx, first)
	if err != nil || got.UserID != ann.ID || !got.ExpiresAt.Equal(later) || !bytes.Equal(got.TokenHash, first) {
		t.Fatalf("unexpected session %+v %v", got, err)
	}
	if err := repo.DeleteSession(ctx, first); err != nil {
		t.Fatal(err)
	}
	wantMissing(t, repo, first)
	if err := repo.DeleteSessionsOf(ctx, ann.ID); err != nil {
		t.Fatal(err)
	}
	wantMissing(t, repo, second)
	if _, err := repo.SessionByHash(ctx, other); err != nil {
		t.Fatalf("another user's session was removed: %v", err)
	}
}

// checkDeleteUser covers the cascade to sessions.
func checkDeleteUser(t *testing.T, repo auth.Repository) {
	ctx := context.Background()
	ann := user("1", "ann")
	mustCreate(t, repo, ann)
	mustSession(t, repo, []byte("s"), ann.ID)
	if err := repo.DeleteUser(ctx, ann.ID); err != nil {
		t.Fatal(err)
	}
	wantMissing(t, repo, []byte("s"))
	if _, err := repo.UserByID(ctx, ann.ID); !errors.Is(err, auth.ErrNotFound) {
		t.Fatalf("want ErrNotFound, got %v", err)
	}
}
