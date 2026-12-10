package energy_test

import (
	"errors"
	"math"
	"testing"
	"time"

	"personaltrainer/api/internal/energy"
	"personaltrainer/api/internal/profile"
)

// TestComputeRejectsZeroProfile checks that Profile{} gives no numbers. t is the test handle.
func TestComputeRejectsZeroProfile(t *testing.T) {
	_, err := energy.Compute(profile.Profile{}, time.Now(), nil)
	if !errors.Is(err, profile.ErrZeroProfile) {
		t.Fatalf("err = %v, want ErrZeroProfile", err)
	}
}

// TestCheckBodyFatPercentRefusesNonFinite covers what JSON cannot express. t is the test handle.
func TestCheckBodyFatPercentRefusesNonFinite(t *testing.T) {
	for _, bad := range []float64{math.NaN(), math.Inf(1), math.Inf(-1)} {
		if energy.CheckBodyFatPercent(&bad) == nil {
			t.Errorf("CheckBodyFatPercent(%v) = nil, want an error", bad)
		}
	}
}
