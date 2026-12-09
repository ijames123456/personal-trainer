package profile

import (
	"errors"
	"fmt"
	"math"
	"slices"
	"strings"
	"testing"
	"time"
)

// now is the fixed clock for every test: no test reads the real time.
var now = time.Date(2026, 6, 1, 0, 0, 0, 0, time.UTC)

// valid returns a synthetic, valid Input. Tests change one field at a time.
func valid() Input {
	return Input{WeightKg: 72.5, HeightCm: 175, BirthYear: 1990, Sex: Male, Activity: Moderate, Goal: Maintain}
}

// TestNewValid checks that a good input becomes a Profile whose getters return it.
// t is the test handle.
func TestNewValid(t *testing.T) {
	p, err := New(valid(), now)
	if err != nil {
		t.Fatalf("want no error, got %v", err)
	}
	if p.WeightKg() != 72.5 || p.HeightCm() != 175 || p.BirthYear() != 1990 ||
		p.Sex() != Male || p.Activity() != Moderate || p.Goal() != Maintain {
		t.Fatalf("getters do not match the input")
	}
}

// TestNewBounds checks each rule at and around its limit, one field per row.
// A row fails only its own subtest. wantField "" means the input is accepted.
func TestNewBounds(t *testing.T) {
	tests := []struct {
		name      string
		change    func(*Input)
		wantField string
	}{
		{"weight below", func(in *Input) { in.WeightKg = 29.9 }, "weight_kg"},
		{"weight min", func(in *Input) { in.WeightKg = 30 }, ""},
		{"weight max", func(in *Input) { in.WeightKg = 300 }, ""},
		{"weight above", func(in *Input) { in.WeightKg = 300.1 }, "weight_kg"},
		{"weight NaN", func(in *Input) { in.WeightKg = math.NaN() }, "weight_kg"},
		{"weight +Inf", func(in *Input) { in.WeightKg = math.Inf(1) }, "weight_kg"},
		{"weight -Inf", func(in *Input) { in.WeightKg = math.Inf(-1) }, "weight_kg"},
		{"height below", func(in *Input) { in.HeightCm = 119.9 }, "height_cm"},
		{"height min", func(in *Input) { in.HeightCm = 120 }, ""},
		{"height max", func(in *Input) { in.HeightCm = 230 }, ""},
		{"height above", func(in *Input) { in.HeightCm = 230.1 }, "height_cm"},
		{"height NaN", func(in *Input) { in.HeightCm = math.NaN() }, "height_cm"},
		{"height +Inf", func(in *Input) { in.HeightCm = math.Inf(1) }, "height_cm"},
		{"height -Inf", func(in *Input) { in.HeightCm = math.Inf(-1) }, "height_cm"},
		{"birth year too old", func(in *Input) { in.BirthYear = 1925 }, "birth_year"},
		{"birth year oldest", func(in *Input) { in.BirthYear = 1926 }, ""},
		{"birth year youngest", func(in *Input) { in.BirthYear = 2008 }, ""},
		{"birth year too young", func(in *Input) { in.BirthYear = 2009 }, "birth_year"},
		{"sex empty", func(in *Input) { in.Sex = "" }, "sex"},
		{"sex unknown", func(in *Input) { in.Sex = "other" }, "sex"},
		{"sex is case-sensitive", func(in *Input) { in.Sex = "Male" }, "sex"},
		{"sex unspecified", func(in *Input) { in.Sex = Unspecified }, ""},
		{"activity min", func(in *Input) { in.Activity = Sedentary }, ""},
		{"activity max", func(in *Input) { in.Activity = VeryActive }, ""},
		{"activity not set", func(in *Input) { in.Activity = 0 }, "activity_level"},
		{"activity above", func(in *Input) { in.Activity = 6 }, "activity_level"},
		{"activity negative", func(in *Input) { in.Activity = -1 }, "activity_level"},
		{"goal empty", func(in *Input) { in.Goal = "" }, "goal"},
		{"goal unknown", func(in *Input) { in.Goal = "bulk" }, "goal"},
		{"goal is case-sensitive", func(in *Input) { in.Goal = "Lose" }, "goal"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			in := valid()
			tt.change(&in)
			_, err := New(in, now)
			assertFields(t, err, tt.wantField)
		})
	}
}

// assertFields fails the test unless err is nil (wantField == "") or reports
// exactly the one field wantField. t is the test handle; it returns nothing.
func assertFields(t *testing.T, err error, wantField string) {
	t.Helper()
	got := Fields(err)
	if wantField == "" {
		if err != nil {
			t.Fatalf("want no error, got %v", err)
		}
		return
	}
	if !slices.Equal(got, []string{wantField}) {
		t.Fatalf("want fields [%s], got %v (err %v)", wantField, got, err)
	}
}

// TestNewReportsEveryField checks that all six bad fields come back at once, in
// the fixed order, and that errors.As still finds a *ValidationError.
func TestNewReportsEveryField(t *testing.T) {
	p, err := New(Input{WeightKg: math.NaN(), HeightCm: 1, BirthYear: 1, Sex: "x", Activity: 0, Goal: "y"}, now)
	want := []string{"weight_kg", "height_cm", "birth_year", "sex", "activity_level", "goal"}
	if got := Fields(err); !slices.Equal(got, want) {
		t.Fatalf("want %v, got %v", want, got)
	}
	var ve *ValidationError
	if !errors.As(err, &ve) {
		t.Fatalf("errors.As should find a *ValidationError")
	}
	if ve.Field != "weight_kg" {
		t.Fatalf("errors.As returns the first match, want weight_kg, got %s", ve.Field)
	}
	if !p.IsZero() {
		t.Fatalf("a failed New must return the zero Profile")
	}
}

// TestBirthYearUsesInjectedClock checks that the same input is valid or not
// depending only on the injected time, including the New Year edge: the same
// instant is 2026 in UTC but 2027 in a UTC+7 zone.
func TestBirthYearUsesInjectedClock(t *testing.T) {
	in := valid()
	in.BirthYear = 2009
	instant := time.Date(2026, 12, 31, 20, 0, 0, 0, time.UTC)
	ict := time.FixedZone("ICT", 7*3600) // FixedZone avoids a tzdata dependency on Windows

	if _, err := New(in, instant); err == nil {
		t.Errorf("2009 should be too young when now is 2026 (UTC)")
	}
	if _, err := New(in, instant.In(ict)); err != nil {
		t.Errorf("2009 should be valid when now is 2027 (ICT): %v", err)
	}
	in.BirthYear = 1990
	if _, err := New(in, time.Date(2126, 1, 1, 0, 0, 0, 0, time.UTC)); err == nil {
		t.Errorf("1990 should be too old when now is 2126")
	}
}

// TestAgeAt checks that age is counted by year only.
func TestAgeAt(t *testing.T) {
	p, _ := New(valid(), now)
	if got := p.AgeAt(now); got != 36 {
		t.Fatalf("want 36, got %d", got)
	}
}

// TestErrorsDoNotEchoInput checks that a rejected value never appears in the
// error text, because the value is health data.
func TestErrorsDoNotEchoInput(t *testing.T) {
	in := valid()
	in.WeightKg = 999.25
	in.HeightCm = 777.5
	in.BirthYear = 1234
	_, err := New(in, now)
	for _, secret := range []string{"999.25", "777.5", "1234"} {
		if strings.Contains(err.Error(), secret) {
			t.Fatalf("error text leaks %s: %v", secret, err)
		}
	}
}

// TestZeroProfile checks IsZero on the zero value and on a real Profile.
func TestZeroProfile(t *testing.T) {
	if !(Profile{}).IsZero() {
		t.Errorf("Profile{} should be zero")
	}
	p, _ := New(valid(), now)
	if p.IsZero() {
		t.Errorf("a Profile from New should not be zero")
	}
}

// TestWithWeight is the Exercise test: it returns a copy, never changes the
// original, and an invalid weight changes nothing.
func TestWithWeight(t *testing.T) {
	p, _ := New(valid(), now)

	q, err := p.WithWeight(80)
	if err != nil {
		t.Fatalf("want no error, got %v", err)
	}
	if q.WeightKg() != 80 || p.WeightKg() != 72.5 {
		t.Fatalf("want copy 80 and original 72.5, got %v and %v", q.WeightKg(), p.WeightKg())
	}

	for _, bad := range []float64{29.9, 300.1, math.NaN(), math.Inf(1), math.Inf(-1)} {
		r, err := p.WithWeight(bad)
		assertFields(t, err, "weight_kg")
		if r != p {
			t.Fatalf("a failed WithWeight must return the original profile")
		}
	}
}

// TestWithWeightOnZeroProfile checks that WithWeight refuses the zero Profile,
// so Profile{} can never become a half-filled value that looks valid.
func TestWithWeightOnZeroProfile(t *testing.T) {
	q, err := Profile{}.WithWeight(70)
	if !errors.Is(err, ErrZeroProfile) || !q.IsZero() {
		t.Fatalf("want ErrZeroProfile and the zero profile, got %v and zero=%v", err, q.IsZero())
	}
}

// TestFieldsSeesThroughWrapping checks that Fields still finds every field
// after the error was wrapped with %w, as a service layer would do.
func TestFieldsSeesThroughWrapping(t *testing.T) {
	_, err := New(Input{}, now)
	wrapped := fmt.Errorf("save profile: %w", err)
	if got, want := Fields(wrapped), Fields(err); len(want) != 6 || !slices.Equal(got, want) {
		t.Fatalf("want %v, got %v", want, got)
	}
}
