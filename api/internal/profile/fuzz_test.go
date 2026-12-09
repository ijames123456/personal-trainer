package profile

import (
	"math"
	"testing"
)

// FuzzNew feeds New with random values. The seeds run in a plain `go test`;
// `go test -fuzz=FuzzNew -fuzztime=30s ./internal/profile` explores more.
// Invariants: New never panics; a rejected input reports at least one field; an
// accepted input has every getter in bounds and finite.
func FuzzNew(f *testing.F) {
	f.Add(72.5, 175.0, 1990, "male", 3, "maintain")
	f.Add(math.NaN(), math.Inf(1), -1, "", 0, "")
	f.Add(30.0, 230.0, 2008, "unspecified", 5, "lose")
	f.Fuzz(func(t *testing.T, w, h float64, year int, sex string, act int, goal string) {
		p, err := New(Input{WeightKg: w, HeightCm: h, BirthYear: year, Sex: Sex(sex), Activity: ActivityLevel(act), Goal: Goal(goal)}, now)
		if err != nil {
			if len(Fields(err)) == 0 {
				t.Fatalf("rejected input reported no field: %v", err)
			}
			return
		}
		assertAccepted(t, p)
	})
}

// assertAccepted fails the test unless every value of the accepted profile p is
// finite and inside its bounds. t is the test handle; it returns nothing.
func assertAccepted(t *testing.T, p Profile) {
	t.Helper()
	if math.IsNaN(p.WeightKg()) || math.IsInf(p.WeightKg(), 0) || p.WeightKg() < MinWeightKg || p.WeightKg() > MaxWeightKg {
		t.Fatalf("accepted a weight out of bounds")
	}
	if math.IsNaN(p.HeightCm()) || math.IsInf(p.HeightCm(), 0) || p.HeightCm() < MinHeightCm || p.HeightCm() > MaxHeightCm {
		t.Fatalf("accepted a height out of bounds")
	}
	if age := p.AgeAt(now); age < MinAgeYears || age > MaxAgeYears {
		t.Fatalf("accepted an age out of bounds: %d", age)
	}
	if _, ok := knownSexes[p.Sex()]; !ok {
		t.Fatalf("accepted an unknown sex")
	}
	if _, ok := knownGoals[p.Goal()]; !ok {
		t.Fatalf("accepted an unknown goal")
	}
	if !p.Activity().valid() {
		t.Fatalf("accepted an activity level out of range")
	}
}
