package auth_test

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"personaltrainer/api/internal/auth"
	"personaltrainer/api/internal/auth/repotest"
)

// password is a synthetic password that satisfies the length rule.
const password = "correct horse battery"

// clock is a time a test can move.
type clock struct{ now time.Time }

// Now returns the current fake time.
func (c *clock) Now() time.Time { return c.now }

// newService returns a service on an empty memory repository, with its clock
// and repository. t is the test handle.
func newService(t *testing.T) (*auth.Service, *clock, *auth.MemoryRepository) {
	t.Helper()
	c := &clock{now: time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)}
	repo := auth.NewMemoryRepository()
	return auth.NewService(repo, auth.NewHasher(), c.Now), c, repo
}

// signUp creates "ann" and returns the token; t is the test handle.
func signUp(t *testing.T, s *auth.Service) string {
	t.Helper()
	_, token, err := s.SignUp(context.Background(), "Ann ", password)
	if err != nil {
		t.Fatal(err)
	}
	return token
}

// TestMemoryRepositoryContract runs the shared contract on the memory repository.
func TestMemoryRepositoryContract(t *testing.T) {
	repotest.Run(t, func(*testing.T) auth.Repository { return auth.NewMemoryRepository() })
}

// TestSignUpStoresNoSecret checks the normalized name and that neither the
// password nor the token is stored as it is.
func TestSignUpStoresNoSecret(t *testing.T) {
	s, _, repo := newService(t)
	token := signUp(t, s)
	u, err := repo.UserByName(context.Background(), "ann")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(u.PasswordHash, "$argon2id$") || strings.Contains(u.PasswordHash, password) {
		t.Fatalf("bad hash %q", u.PasswordHash)
	}
	if _, err := repo.SessionByHash(context.Background(), []byte(token)); !errors.Is(err, auth.ErrNotFound) {
		t.Fatal("the raw token is stored")
	}
}

// TestSignUpRejectsBothFields checks that every bad field is reported at once.
func TestSignUpRejectsBothFields(t *testing.T) {
	s, _, _ := newService(t)
	_, _, err := s.SignUp(context.Background(), "a b", "short")
	joined, ok := err.(interface{ Unwrap() []error })
	if !ok || len(joined.Unwrap()) != 2 {
		t.Fatalf("want two errors, got %v", err)
	}
}

// TestLogin checks the right password and that every failure looks the same.
func TestLogin(t *testing.T) {
	s, _, _ := newService(t)
	signUp(t, s)
	ctx := context.Background()
	if _, token, err := s.Login(ctx, "ANN", password); err != nil || token == "" {
		t.Fatalf("want a token, got %v", err)
	}
	for _, c := range [][2]string{{"ann", password + "x"}, {"nobody", password}, {"ann", strings.Repeat("a", 200)}} {
		if _, _, err := s.Login(ctx, c[0], c[1]); !errors.Is(err, auth.ErrBadCredentials) {
			t.Fatalf("%q: want ErrBadCredentials, got %v", c[0], err)
		}
	}
}

// TestSessionExpiresAndSlides checks the 30-day window and that use moves it.
func TestSessionExpiresAndSlides(t *testing.T) {
	s, c, _ := newService(t)
	token := signUp(t, s)
	ctx := context.Background()

	c.now = c.now.Add(time.Hour)
	if _, extended, err := s.Authenticate(ctx, token); err != nil || extended {
		t.Fatalf("within a day: extended=%v err=%v", extended, err)
	}
	c.now = c.now.Add(29 * 24 * time.Hour)
	if _, extended, err := s.Authenticate(ctx, token); err != nil || !extended {
		t.Fatalf("day 29: extended=%v err=%v", extended, err)
	}
	c.now = c.now.Add(auth.SessionTTL)
	if _, _, err := s.Authenticate(ctx, token); !errors.Is(err, auth.ErrUnauthorized) {
		t.Fatalf("want ErrUnauthorized at the expiry, got %v", err)
	}
}

// TestLogoutAll checks that every session of the user ends.
func TestLogoutAll(t *testing.T) {
	s, _, _ := newService(t)
	first := signUp(t, s)
	ctx := context.Background()
	u, second, err := s.Login(ctx, "ann", password)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.LogoutAll(ctx, u.ID); err != nil {
		t.Fatal(err)
	}
	for _, token := range []string{first, second} {
		if _, _, err := s.Authenticate(ctx, token); !errors.Is(err, auth.ErrUnauthorized) {
			t.Fatalf("session survived: %v", err)
		}
	}
}

// TestLimiter checks the limit, the separate keys and the new window.
func TestLimiter(t *testing.T) {
	c := &clock{now: time.Unix(0, 0)}
	l := auth.NewLimiter(2, time.Minute, c.Now)
	got := []bool{l.Allow("a"), l.Allow("a"), l.Allow("a"), l.Allow("b")}
	want := []bool{true, true, false, true}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("attempt %d: got %v want %v", i, got[i], want[i])
		}
	}
	c.now = c.now.Add(time.Minute)
	if !l.Allow("a") {
		t.Fatal("a new window must allow again")
	}
}
