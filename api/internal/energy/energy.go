// Package energy estimates BMR, TDEE, the calorie target and protein from a
// body profile. It mirrors web/src/energy; testdata/energy/vectors.json keeps
// the two in step. It knows nothing about HTTP or the database.
// "Unverified" means nobody has checked a number against its original source.
package energy

import (
	"math"
	"time"

	"personaltrainer/api/internal/profile"
)

// Body-fat bounds, inclusive. A design choice that mainly catches typos.
const (
	// MinBodyFatPercent is the lowest accepted body-fat percentage.
	MinBodyFatPercent = 3.0
	// MaxBodyFatPercent is the highest accepted body-fat percentage.
	MaxBodyFatPercent = 60.0
)

// These must equal the values in web/src/energy/constants.ts.
const (
	// Half of the gap between two activity levels (a design choice).
	multiplierHalfGap = 0.0875
	// BMR is about +-10% (unverified).
	bmrLowFactor  = 0.9
	bmrHighFactor = 1.1
	// Gain surplus in kcal per day (unverified).
	gainLowKcal   = 200.0
	gainPointKcal = 275.0
	gainHighKcal  = 350.0
	// Loss deficit: a share of TDEE inside fixed limits (unverified).
	lossFraction   = 0.15
	minDeficitKcal = 300.0
	maxDeficitKcal = 750.0
	// WHO underweight cut-off (citation not checked).
	minBMIForLoss         = 18.5
	kcalPerKg             = 7700.0
	maxWeeklyLossFraction = 0.01
	// Protein in grams per kg of body weight (unverified).
	proteinLowPerKg     = 1.6
	proteinDefaultPerKg = 1.8
	proteinLossPerKg    = 2.0
	proteinHighPerKg    = 2.2
	highBMIForProtein   = 30.0
	// Katch-McArdle (unverified).
	katchBaseKcal       = 370.0
	katchKcalPerLeanKg  = 21.6
	leanMassToleranceKg = 0.5
)

// Mifflin-St Jeor offsets (unverified); the unspecified one is our own midpoint.
var mifflinSexOffset = map[profile.Sex]float64{profile.Male: 5, profile.Female: -161, profile.Unspecified: -78}

// Usual TDEE multipliers (unverified).
var activityMultipliers = map[profile.ActivityLevel]float64{
	profile.Sedentary:  1.2,
	profile.Light:      1.375,
	profile.Moderate:   1.55,
	profile.Active:     1.725,
	profile.VeryActive: 1.9,
}

// General minimum intake, a rule of thumb rather than a medical standard.
var sexFloorKcal = map[profile.Sex]float64{profile.Male: 1500, profile.Female: 1200, profile.Unspecified: 1350}

// BMRMethod says which formula produced the BMR.
type BMRMethod string

// The BMR formulas.
const (
	MifflinStJeorMethod BMRMethod = "mifflin_st_jeor"
	KatchMcArdleMethod  BMRMethod = "katch_mcardle"
)

// Warning is a code, not a sentence: the client decides the wording.
type Warning string

// The warning codes, listed in the order Compute reports them.
const (
	BMIBelow185               Warning = "bmi_below_18_5"
	FloorApplied              Warning = "floor_applied"
	LossRateAbove1PctWeek     Warning = "loss_rate_above_1pct_week"
	TargetBelowGeneralMinimum Warning = "target_below_general_minimum"
	ProteinBasedOnTotalWeight Warning = "protein_based_on_total_weight"
)

// Range is an estimate with its uncertainty, in whole numbers.
type Range struct{ Low, Point, High int }

// Estimate is the result of Compute. It is health data: never log or format it.
type Estimate struct {
	Method                     BMRMethod
	BMI                        float64
	BMR, TDEE, Target, Protein Range
	Warnings                   []Warning
}

// span is a Range before rounding.
type span struct{ low, point, high float64 }

// round turns s into whole numbers. math.Round rounds halves away from zero,
// which equals JavaScript's Math.round for values that are not negative.
func (s span) round() Range {
	return Range{Low: int(math.Round(s.low)), Point: int(math.Round(s.point)), High: int(math.Round(s.high))}
}

// MifflinStJeor returns the unrounded BMR in kcal per day for the given weight
// (kg), height (cm), age (years) and sex.
func MifflinStJeor(weightKg, heightCm float64, ageYears int, sex profile.Sex) float64 {
	return 10*weightKg + 6.25*heightCm - 5*float64(ageYears) + mifflinSexOffset[sex]
}

// KatchMcArdle returns the unrounded BMR in kcal per day for a lean mass in kg.
func KatchMcArdle(leanMassKg float64) float64 {
	return katchBaseKcal + katchKcalPerLeanKg*leanMassKg
}

// BMI returns the unrounded body mass index for a weight (kg) and height (cm).
func BMI(weightKg, heightCm float64) float64 {
	metres := heightCm / 100
	return weightKg / (metres * metres)
}

// LossRateTooHigh reports whether a daily deficit in kcal means losing more than
// 1% of weightKg a week. Exactly 1% is allowed.
func LossRateTooHigh(weightKg, deficitKcalPerDay float64) bool {
	return deficitKcalPerDay*7/kcalPerKg > maxWeeklyLossFraction*weightKg
}

// LeanMassFromBMR returns the lean mass in kg implied by a BMR in kcal per day.
func LeanMassFromBMR(bmrKcal float64) float64 {
	return (bmrKcal - katchBaseKcal) / katchKcalPerLeanKg
}

// LeanMassMismatch reports whether weight minus fat mass (kg) differs from the
// lean mass implied by bmrKcal by more than the tolerance.
func LeanMassMismatch(weightKg, fatMassKg, bmrKcal float64) bool {
	return math.Abs(weightKg-fatMassKg-LeanMassFromBMR(bmrKcal)) > leanMassToleranceKg
}

// CheckBodyFatPercent returns nil when bodyFat is nil (not measured) or in
// range, otherwise a *profile.ValidationError that does not contain the value.
func CheckBodyFatPercent(bodyFat *float64) error {
	if bodyFat == nil {
		return nil
	}
	// NaN fails both comparisons, so test the accepted range and negate it.
	if *bodyFat >= MinBodyFatPercent && *bodyFat <= MaxBodyFatPercent {
		return nil
	}
	return &profile.ValidationError{Field: "body_fat_percent", Message: "must be between 3 and 60"}
}

// Compute returns the estimate for p at now (only the year of now is used).
// bodyFat is optional; when set, Katch-McArdle replaces Mifflin-St Jeor.
// It returns profile.ErrZeroProfile for Profile{} and a
// *profile.ValidationError for a body-fat value out of range.
func Compute(p profile.Profile, now time.Time, bodyFat *float64) (Estimate, error) {
	if p.IsZero() {
		return Estimate{}, profile.ErrZeroProfile
	}
	if err := CheckBodyFatPercent(bodyFat); err != nil {
		return Estimate{}, err
	}

	rawBMI := BMI(p.WeightKg(), p.HeightCm())
	method, basal := basalRate(p, now, bodyFat)
	bmr := span{basal * bmrLowFactor, basal, basal * bmrHighFactor}
	tdee := tdeeSpan(bmr, activityMultipliers[p.Activity()])
	target, floored := calorieTarget(p, tdee, basal, rawBMI)

	return Estimate{
		Method:   method,
		BMI:      math.Round(rawBMI*10) / 10,
		BMR:      bmr.round(),
		TDEE:     tdee.round(),
		Target:   target.round(),
		Protein:  proteinSpan(p).round(),
		Warnings: warnings(p, bodyFat, rawBMI, tdee.point-target.point, target.point, floored),
	}, nil
}

// basalRate returns the formula used and the unrounded BMR for p at now.
// bodyFat may be nil.
func basalRate(p profile.Profile, now time.Time, bodyFat *float64) (BMRMethod, float64) {
	if bodyFat == nil {
		return MifflinStJeorMethod, MifflinStJeor(p.WeightKg(), p.HeightCm(), p.AgeAt(now), p.Sex())
	}
	return KatchMcArdleMethod, KatchMcArdle(p.WeightKg() * (1 - *bodyFat/100))
}

// tdeeSpan scales the BMR span by the multiplier, widening both ends.
func tdeeSpan(bmr span, multiplier float64) span {
	return span{
		low:   bmr.low * (multiplier - multiplierHalfGap),
		point: bmr.point * multiplier,
		high:  bmr.high * (multiplier + multiplierHalfGap),
	}
}

// calorieTarget returns the unrounded target for the goal of p and whether the
// safety floor changed its point value.
func calorieTarget(p profile.Profile, tdee span, basal, rawBMI float64) (span, bool) {
	switch p.Goal() {
	case profile.Gain:
		return span{tdee.low + gainLowKcal, tdee.point + gainPointKcal, tdee.high + gainHighKcal}, false
	case profile.Lose:
		return loseTarget(p.Sex(), tdee, basal, rawBMI)
	default:
		return tdee, false
	}
}

// loseTarget subtracts the deficit from tdee, but not below the floor and never
// above tdee itself. Underweight users get no deficit. The bool reports whether
// the floor changed the point value.
func loseTarget(sex profile.Sex, tdee span, basal, rawBMI float64) (span, bool) {
	if rawBMI < minBMIForLoss {
		return tdee, false
	}
	deficit := math.Min(maxDeficitKcal, math.Max(minDeficitKcal, lossFraction*tdee.point))
	floor := math.Max(basal, sexFloorKcal[sex])
	target := span{
		low:   clampToFloor(tdee.low-deficit, floor, tdee.low),
		point: clampToFloor(tdee.point-deficit, floor, tdee.point),
		high:  clampToFloor(tdee.high-deficit, floor, tdee.high),
	}
	return target, target.point != tdee.point-deficit
}

// clampToFloor raises target to floor without going above tdee.
func clampToFloor(target, floor, tdee float64) float64 {
	return math.Min(tdee, math.Max(target, floor))
}

// proteinSpan returns the unrounded grams of protein per day for p.
func proteinSpan(p profile.Profile) span {
	point := proteinDefaultPerKg
	if p.Goal() == profile.Lose {
		point = proteinLossPerKg
	}
	kg := p.WeightKg()
	return span{proteinLowPerKg * kg, point * kg, proteinHighPerKg * kg}
}

// warnings returns the codes that apply, in a fixed order, as a non-nil slice.
// deficit and targetPoint are unrounded kcal per day.
func warnings(p profile.Profile, bodyFat *float64, rawBMI, deficit, targetPoint float64, floored bool) []Warning {
	checks := []struct {
		code    Warning
		applies bool
	}{
		{BMIBelow185, p.Goal() == profile.Lose && rawBMI < minBMIForLoss},
		{FloorApplied, floored},
		{LossRateAbove1PctWeek, LossRateTooHigh(p.WeightKg(), deficit)},
		{TargetBelowGeneralMinimum, targetPoint < sexFloorKcal[p.Sex()]},
		{ProteinBasedOnTotalWeight, bodyFat == nil && rawBMI >= highBMIForProtein},
	}
	codes := []Warning{}
	for _, c := range checks {
		codes = appendIf(codes, c.applies, c.code)
	}
	return codes
}

// appendIf returns codes with code appended when applies is true.
func appendIf(codes []Warning, applies bool, code Warning) []Warning {
	if !applies {
		return codes
	}
	return append(codes, code)
}
