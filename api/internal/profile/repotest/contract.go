// Package repotest holds the contract every profile.Repository must satisfy.
package repotest

import (
	"context"
	"errors"
	"testing"
	"time"

	"personaltrainer/api/internal/profile"
)

// The two synthetic owners the contract uses. A repository with a foreign key
// to users must create them first.
const (
	UserA = "u_0000000000000000000000000000000a"
	UserB = "u_0000000000000000000000000000000b"
)

// Run checks the behaviour of a repository. t is the test handle; newRepo must
// return an empty repository that knows UserA and UserB.
func Run(t *testing.T, newRepo func(t *testing.T) profile.Repository) {
	t.Helper()
	t.Run("last writer wins", func(t *testing.T) { checkLastWriterWins(t, newRepo(t)) })
	t.Run("owners are separate", func(t *testing.T) { checkOwners(t, newRepo(t)) })
}

// record returns a synthetic record with the given weight, saved ms
// milliseconds after 1970. t is the test handle.
func record(t *testing.T, weightKg float64, ms int64) profile.Record {
	t.Helper()
	p, err := profile.Restore(profile.Input{
		WeightKg: weightKg, HeightCm: 170, BirthYear: 1996,
		Sex: profile.Unspecified, Activity: profile.Light, Goal: profile.Maintain,
	})
	if err != nil {
		t.Fatal(err)
	}
	return profile.Record{Profile: p, SavedAt: time.UnixMilli(ms)}
}

// put stores rec for userID and fails t unless the winner equals want.
func put(t *testing.T, repo profile.Repository, userID string, rec, want profile.Record) {
	t.Helper()
	got, err := repo.PutIfNewer(context.Background(), userID, rec)
	if err != nil {
		t.Fatal(err)
	}
	if got.Profile != want.Profile || !got.SavedAt.Equal(want.SavedAt) {
		t.Fatal("PutIfNewer returned the wrong winner")
	}
}

// stored fails t unless the record of userID equals want.
func stored(t *testing.T, repo profile.Repository, userID string, want profile.Record) {
	t.Helper()
	got, err := repo.Get(context.Background(), userID)
	if err != nil {
		t.Fatal(err)
	}
	if got.Profile != want.Profile || !got.SavedAt.Equal(want.SavedAt) {
		t.Fatal("Get returned the wrong record")
	}
}

// checkLastWriterWins covers newer, older and equal save times.
func checkLastWriterWins(t *testing.T, repo profile.Repository) {
	if _, err := repo.Get(context.Background(), UserA); !errors.Is(err, profile.ErrNotFound) {
		t.Fatalf("want ErrNotFound, got %v", err)
	}
	first := record(t, 70, 2000)
	put(t, repo, UserA, first, first)
	put(t, repo, UserA, record(t, 60, 1999), first)
	put(t, repo, UserA, record(t, 61, 2000), first)
	newer := record(t, 80, 2001)
	put(t, repo, UserA, newer, newer)
	stored(t, repo, UserA, newer)
}

// checkOwners covers that one user's writes and deletes leave the other alone.
func checkOwners(t *testing.T, repo profile.Repository) {
	a, b := record(t, 70, 2000), record(t, 90, 1000)
	put(t, repo, UserA, a, a)
	put(t, repo, UserB, b, b)
	stored(t, repo, UserA, a)
	if err := repo.Delete(context.Background(), UserA); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.Get(context.Background(), UserA); !errors.Is(err, profile.ErrNotFound) {
		t.Fatalf("want ErrNotFound, got %v", err)
	}
	stored(t, repo, UserB, b)
}
