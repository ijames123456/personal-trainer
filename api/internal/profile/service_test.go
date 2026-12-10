package profile_test

import (
	"context"
	"slices"
	"testing"
	"time"

	"personaltrainer/api/internal/profile"
	"personaltrainer/api/internal/profile/repotest"
)

// TestMemoryRepositoryContract runs the shared contract on the memory repository.
func TestMemoryRepositoryContract(t *testing.T) {
	repotest.Run(t, func(*testing.T) profile.Repository { return profile.NewMemoryRepository() })
}

// TestServiceSave checks the clock limit and that every bad field is reported.
func TestServiceSave(t *testing.T) {
	now := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	s := profile.NewService(profile.NewMemoryRepository(), func() time.Time { return now })
	good := profile.Input{
		WeightKg: 70, HeightCm: 170, BirthYear: 1996,
		Sex: profile.Male, Activity: profile.Light, Goal: profile.Lose,
	}
	if _, err := s.Save(context.Background(), repotest.UserA, good, now.Add(profile.MaxClockSkew)); err != nil {
		t.Fatalf("one day ahead must be accepted: %v", err)
	}
	bad := good
	bad.WeightKg = 1
	_, err := s.Save(context.Background(), repotest.UserA, bad, now.Add(profile.MaxClockSkew+time.Millisecond))
	if got := profile.Fields(err); !slices.Equal(got, []string{"weight_kg", "saved_at"}) {
		t.Fatalf("got fields %v", got)
	}
}

// TestRestoreKeepsOldBirthYears checks that a stored profile stays readable
// after the age range has moved past it.
func TestRestoreKeepsOldBirthYears(t *testing.T) {
	_, err := profile.Restore(profile.Input{
		WeightKg: 70, HeightCm: 170, BirthYear: 1850,
		Sex: profile.Male, Activity: profile.Light, Goal: profile.Lose,
	})
	if err != nil {
		t.Fatal(err)
	}
}
