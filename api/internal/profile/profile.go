// Package profile holds the user's body profile that the energy formulas use.
// It knows nothing about HTTP, the database or the formulas themselves.
// Values are metric only: converting pounds or inches is a job for the UI.
package profile

import (
	"errors"
	"fmt"
	"math"
	"time"
)

// The bounds below are inclusive. They are rules of the domain, so they are
// exported: the web layer and the tests can quote them instead of copying numbers.
const (
	// MinWeightKg is the lowest body weight the app accepts, in kilograms.
	MinWeightKg = 30.0
	// MaxWeightKg is the highest body weight the app accepts, in kilograms.
	MaxWeightKg = 300.0
	// MinHeightCm is the lowest height the app accepts, in centimetres.
	MinHeightCm = 120.0
	// MaxHeightCm is the highest height the app accepts, in centimetres.
	MaxHeightCm = 230.0
	// MinAgeYears: the formulas are validated on adults, and the app does not
	// keep data about minors.
	MinAgeYears = 18
	// MaxAgeYears is the oldest age the app accepts; it also catches typos such as 1900.
	MaxAgeYears = 100
)

// Input is the raw data a caller wants to turn into a Profile.
// Its fields are exported so a caller can fill it in; nothing here is trusted
// until New has checked it. It holds health data too, so it is redacted the
// same way as Profile (see redact.go).
type Input struct {
	WeightKg  float64
	HeightCm  float64
	BirthYear int
	Sex       Sex
	Activity  ActivityLevel
	Goal      Goal
}

// Profile is a validated body profile. Its fields are unexported, so code
// outside this package can only get one through New (or WithWeight), and every
// Profile that came from there passed the rules. This is "parse, don't
// validate": compare Exercise, which has exported fields and a Validate method.
//
// Go cannot forbid the zero value Profile{}; use IsZero to detect it.
// The value is small and has no mutating methods, so it is passed by value.
type Profile struct {
	weightKg  float64
	heightCm  float64
	birthYear int
	sex       Sex
	activity  ActivityLevel
	goal      Goal
}

// New validates in and returns a Profile.
// now is injected (never time.Now inside the domain) so the birth-year range is
// testable; the caller chooses the time zone, which only matters around New Year.
// When some fields are wrong it returns the zero Profile and an error that
// joins one *ValidationError per bad field, in a fixed order; read them with Fields.
func New(in Input, now time.Time) (Profile, error) {
	err := errors.Join(
		checkWeight(in.WeightKg),
		checkHeight(in.HeightCm),
		checkBirthYear(in.BirthYear, now),
		checkSex(in.Sex),
		checkActivity(in.Activity),
		checkGoal(in.Goal),
	)
	if err != nil {
		return Profile{}, err
	}
	return Profile{
		weightKg:  in.WeightKg,
		heightCm:  in.HeightCm,
		birthYear: in.BirthYear,
		sex:       in.Sex,
		activity:  in.Activity,
		goal:      in.Goal,
	}, nil
}

// Restore rebuilds a Profile that storage kept. It applies every rule of New
// except the birth-year range: that range moves with the calendar, and a
// profile that was valid when it was saved must stay readable.
func Restore(in Input) (Profile, error) {
	err := errors.Join(
		checkWeight(in.WeightKg),
		checkHeight(in.HeightCm),
		checkSex(in.Sex),
		checkActivity(in.Activity),
		checkGoal(in.Goal),
	)
	if err != nil {
		return Profile{}, err
	}
	return Profile{
		weightKg:  in.WeightKg,
		heightCm:  in.HeightCm,
		birthYear: in.BirthYear,
		sex:       in.Sex,
		activity:  in.Activity,
		goal:      in.Goal,
	}, nil
}

// checkRange returns a *ValidationError for field unless v is finite and lies
// in [lo, hi]. The explicit NaN check matters: every comparison with NaN is
// false, so "v < lo || v > hi" alone would let NaN through.
// The message names the bounds, never the value.
func checkRange(field string, v, lo, hi float64) error {
	if math.IsNaN(v) || math.IsInf(v, 0) || v < lo || v > hi {
		return &ValidationError{Field: field, Message: fmt.Sprintf("must be between %g and %g", lo, hi)}
	}
	return nil
}

// checkWeight validates a weight in kilograms. It returns nil or a *ValidationError.
func checkWeight(kg float64) error {
	return checkRange("weight_kg", kg, MinWeightKg, MaxWeightKg)
}

// checkHeight validates a height in centimetres. It returns nil or a *ValidationError.
func checkHeight(cm float64) error {
	return checkRange("height_cm", cm, MinHeightCm, MaxHeightCm)
}

// checkBirthYear accepts years from now.Year()-MaxAgeYears to
// now.Year()-MinAgeYears. It returns nil or a *ValidationError whose message
// shows the allowed range, never the year that was given.
func checkBirthYear(year int, now time.Time) error {
	lo, hi := now.Year()-MaxAgeYears, now.Year()-MinAgeYears
	if year < lo || year > hi {
		return &ValidationError{Field: "birth_year", Message: fmt.Sprintf("must be between %d and %d", lo, hi)}
	}
	return nil
}

// WeightKg returns the weight in kilograms.
func (p Profile) WeightKg() float64 { return p.weightKg }

// HeightCm returns the height in centimetres.
func (p Profile) HeightCm() float64 { return p.heightCm }

// BirthYear returns the year of birth. The app never stores a full birth date.
func (p Profile) BirthYear() int { return p.birthYear }

// Sex returns the sex used by the formula (male, female or unspecified).
func (p Profile) Sex() Sex { return p.sex }

// Activity returns the activity level.
func (p Profile) Activity() ActivityLevel { return p.activity }

// Goal returns the body-weight goal.
func (p Profile) Goal() Goal { return p.goal }

// AgeAt returns the age in years at now, counted by year only
// (now.Year() minus the birth year). It can be one too high before the birthday,
// because only the year is stored.
func (p Profile) AgeAt(now time.Time) int { return now.Year() - p.birthYear }

// ErrZeroProfile is returned when a method that needs a real Profile is called
// on the zero value Profile{}, which never came from New.
var ErrZeroProfile = errors.New("profile is the zero value")

// IsZero reports whether p is the zero value Profile{}, which never came from New.
func (p Profile) IsZero() bool { return p == Profile{} }

// WithWeight returns a copy of p with a new weight, since weight changes often
// (for example after an InBody scan). The receiver is a value, so p itself is
// never modified. kg is checked with the same rule as New; on error the
// original profile is returned unchanged together with a *ValidationError.
// On the zero Profile it returns ErrZeroProfile: setting one weight must not
// turn Profile{} into a value that looks valid.
func (p Profile) WithWeight(kg float64) (Profile, error) {
	if p.IsZero() {
		return p, ErrZeroProfile
	}
	if err := checkWeight(kg); err != nil {
		return p, err
	}
	p.weightKg = kg
	return p, nil
}
