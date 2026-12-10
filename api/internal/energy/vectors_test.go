package energy_test

import (
	"bytes"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"personaltrainer/api/internal/energy"
	"personaltrainer/api/internal/profile"
)

// vectorInput is the "input" object of a case in testdata/energy/vectors.json.
type vectorInput struct {
	WeightKg       float64      `json:"weight_kg"`
	HeightCm       float64      `json:"height_cm"`
	BirthYear      int          `json:"birth_year"`
	Sex            profile.Sex  `json:"sex"`
	ActivityLevel  string       `json:"activity_level"`
	Goal           profile.Goal `json:"goal"`
	BodyFatPercent *float64     `json:"body_fat_percent"`
}

// wireRange is a low/point/high object.
type wireRange struct {
	Low   int `json:"low"`
	Point int `json:"point"`
	High  int `json:"high"`
}

// wireEstimate is the "want" object of an estimate case.
type wireEstimate struct {
	Method   energy.BMRMethod `json:"bmr_method"`
	BMI      float64          `json:"bmi"`
	BMR      wireRange        `json:"bmr_kcal"`
	TDEE     wireRange        `json:"tdee_kcal"`
	Target   wireRange        `json:"target_kcal"`
	Protein  wireRange        `json:"protein_g"`
	Warnings []energy.Warning `json:"warnings"`
}

// vectorFile is the whole shared file.
type vectorFile struct {
	Version   int    `json:"version"`
	Note      string `json:"note"`
	Estimates []struct {
		Name        string       `json:"name"`
		CurrentYear int          `json:"current_year"`
		Input       vectorInput  `json:"input"`
		Want        wireEstimate `json:"want"`
	} `json:"estimates"`
	Validation []struct {
		Name        string      `json:"name"`
		CurrentYear int         `json:"current_year"`
		Input       vectorInput `json:"input"`
		WantFields  []string    `json:"want_fields"`
	} `json:"validation"`
	LossRate []struct {
		WeightKg float64 `json:"weight_kg"`
		Deficit  float64 `json:"deficit_kcal_per_day"`
		Want     bool    `json:"want"`
	} `json:"loss_rate"`
	LeanMass []struct {
		WeightKg  float64 `json:"weight_kg"`
		FatMassKg float64 `json:"fat_mass_kg"`
		BMRKcal   float64 `json:"bmr_kcal"`
		Want      bool    `json:"want"`
	} `json:"lean_mass_check"`
}

// loadVectors reads the file shared with the web tests. go test runs in the
// package folder, so the repository root is three levels up. It fails t when the
// file is missing, has an unknown field, or has lost cases.
func loadVectors(t *testing.T) vectorFile {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "testdata", "energy", "vectors.json"))
	if err != nil {
		t.Fatal(err)
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	var f vectorFile
	if err := dec.Decode(&f); err != nil {
		t.Fatal(err)
	}
	if len(f.Estimates) < 11 || len(f.Validation) < 5 || len(f.LossRate) < 4 || len(f.LeanMass) < 4 {
		t.Fatal("vector file has too few cases")
	}
	if f.Version != 1 {
		t.Fatalf("vector file version = %d, want 1", f.Version)
	}
	return f
}

// newProfile builds a Profile from a vector input at midyear of year. It returns
// the profile and the error of profile.New; it fails t on an unknown activity.
func newProfile(t *testing.T, in vectorInput, year int) (profile.Profile, time.Time, error) {
	t.Helper()
	activity, err := profile.ParseActivityLevel(in.ActivityLevel)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(year, time.June, 1, 0, 0, 0, 0, time.UTC)
	p, err := profile.New(profile.Input{
		WeightKg: in.WeightKg, HeightCm: in.HeightCm, BirthYear: in.BirthYear,
		Sex: in.Sex, Activity: activity, Goal: in.Goal,
	}, now)
	return p, now, err
}

// toWire converts a Range for comparison with the vectors.
func toWire(r energy.Range) wireRange { return wireRange(r) }

// checkEstimate computes one case and compares every field with want.
func checkEstimate(t *testing.T, in vectorInput, year int, want wireEstimate) {
	t.Helper()
	// A missing "want" key decodes to zero values, so refuse it by name.
	if want.Method == "" {
		t.Fatal("case has no expected values")
	}
	p, now, err := newProfile(t, in, year)
	if err != nil {
		t.Fatal(err)
	}
	e, err := energy.Compute(p, now, in.BodyFatPercent)
	if err != nil {
		t.Fatal(err)
	}
	got := wireEstimate{
		Method: e.Method, BMI: e.BMI, BMR: toWire(e.BMR), TDEE: toWire(e.TDEE),
		Target: toWire(e.Target), Protein: toWire(e.Protein), Warnings: e.Warnings,
	}
	if got.Method != want.Method || got.BMI != want.BMI || got.BMR != want.BMR || got.TDEE != want.TDEE ||
		got.Target != want.Target || got.Protein != want.Protein || !slices.Equal(got.Warnings, want.Warnings) {
		t.Errorf("got %+v, want %+v", got, want) // synthetic data, safe to print
	}
}

// TestSharedEstimates runs the estimate vectors. t is the test handle.
func TestSharedEstimates(t *testing.T) {
	for _, c := range loadVectors(t).Estimates {
		t.Run(c.Name, func(t *testing.T) { checkEstimate(t, c.Input, c.CurrentYear, c.Want) })
	}
}

// checkFields compares the invalid fields of one input with want.
func checkFields(t *testing.T, in vectorInput, year int, want []string) {
	t.Helper()
	_, _, err := newProfile(t, in, year)
	got := profile.Fields(errors.Join(err, energy.CheckBodyFatPercent(in.BodyFatPercent)))
	if !slices.Equal(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
}

// TestSharedValidation runs the validation vectors. t is the test handle.
func TestSharedValidation(t *testing.T) {
	for _, c := range loadVectors(t).Validation {
		t.Run(c.Name, func(t *testing.T) { checkFields(t, c.Input, c.CurrentYear, c.WantFields) })
	}
}

// TestSharedChecks runs the loss-rate and lean-mass vectors. t is the test handle.
func TestSharedChecks(t *testing.T) {
	f := loadVectors(t)
	for _, c := range f.LossRate {
		if got := energy.LossRateTooHigh(c.WeightKg, c.Deficit); got != c.Want {
			t.Errorf("LossRateTooHigh(%g, %g) = %v, want %v", c.WeightKg, c.Deficit, got, c.Want)
		}
	}
	for _, c := range f.LeanMass {
		if got := energy.LeanMassMismatch(c.WeightKg, c.FatMassKg, c.BMRKcal); got != c.Want {
			t.Errorf("LeanMassMismatch(%g, %g, %g) = %v, want %v", c.WeightKg, c.FatMassKg, c.BMRKcal, got, c.Want)
		}
	}
}
