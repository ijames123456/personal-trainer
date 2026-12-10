// This file is the training log: logged workouts and programs, as the device
// makes them. These are personal data: never log them, and never put a value
// into an error message.

package workout

import (
	"fmt"
	"math"
	"strings"
	"time"
)

// Bounds of a workout and a program, inclusive. web/src/workouts/validate.ts
// has the same numbers; change both together.
const (
	minReps       = 1
	maxReps       = 100
	maxWeightKg   = 500
	weightStepKg  = 0.25
	maxTargetSets = 10
	maxEntries    = 30
	maxSets       = 20
	maxItems      = 30
)

// ID prefixes. The device makes these IDs, because a workout starts without a network.
const (
	workoutPrefix = "w_"
	programPrefix = "p_"
	keyPrefix     = "k_"
)

// Set is one performed set. WeightKg 0 means bodyweight.
// LoggedAt is milliseconds since 1970, as on the device.
//
// The json tags describe the stored document, which is also what the API sends:
// a workout is a snapshot, so one shape serves both.
type Set struct {
	Reps     int     `json:"reps"`
	WeightKg float64 `json:"weight_kg"`
	LoggedAt int64   `json:"logged_at"`
}

// Target is what a program asks for.
type Target struct {
	Sets    int `json:"sets"`
	RepsMin int `json:"reps_min"`
	RepsMax int `json:"reps_max"`
}

// Entry is one exercise inside a workout. The exercise name is a copy, so
// history stays readable when the exercise changes. Target is optional.
type Entry struct {
	Key          string  `json:"key"`
	ExerciseID   string  `json:"exercise_id"`
	ExerciseName string  `json:"exercise_name"`
	Target       *Target `json:"target,omitempty"`
	Sets         []Set   `json:"sets"`
}

// Workout is one finished training session. A workout in progress stays on the
// device, so FinishedAt is always set here.
type Workout struct {
	ID          string  `json:"id"`
	StartedAt   int64   `json:"started_at"`
	FinishedAt  int64   `json:"finished_at"`
	ProgramID   string  `json:"program_id,omitempty"`
	ProgramName string  `json:"program_name,omitempty"`
	Entries     []Entry `json:"entries"`
}

// PlannedExercise is one exercise of a program.
type PlannedExercise struct {
	Key          string `json:"key"`
	ExerciseID   string `json:"exercise_id"`
	ExerciseName string `json:"exercise_name"`
	Target       Target `json:"target"`
}

// Program is a named template. A deleted program stays as a "tombstone" (ID,
// UpdatedAt, Deleted): without it, a second device that still has the program
// would upload it again.
type Program struct {
	ID        string            `json:"id"`
	Name      string            `json:"name,omitempty"`
	Items     []PlannedExercise `json:"items,omitempty"`
	UpdatedAt int64             `json:"updated_at"`
	Deleted   bool              `json:"deleted"`
}

// invalid builds the *ValidationError of one field. field is a path such as
// "entries[0].sets[1].reps"; message is fixed text without values.
func invalid(field, message string) error {
	return &ValidationError{Field: field, Message: message}
}

// hasID reports whether id is prefix followed by 32 lower-case hex digits.
// It reuses the exercise ID check on the digits.
func hasID(id, prefix string) bool {
	rest, ok := strings.CutPrefix(id, prefix)
	return ok && validID(idPrefix+rest)
}

// checkTime returns nil when ms is after 1970 and at most MaxClockSkew ahead of
// now, otherwise a *ValidationError for field.
func checkTime(field string, ms int64, now time.Time) error {
	if ms <= 0 || ms > now.Add(MaxClockSkew).UnixMilli() {
		return invalid(field, "must be a past time, or at most one day ahead")
	}
	return nil
}

// checkName applies the exercise name rules to a copied or program name. It
// refuses outer spaces instead of trimming them: the server stores a workout
// exactly as sent, so that sending it again compares equal.
// It returns nil or a *ValidationError for field.
func checkName(field, name string) error {
	if name != strings.TrimSpace(name) {
		return invalid(field, "must not start or end with a space")
	}
	if validateName(name) != nil {
		return invalid(field, "is not a valid name")
	}
	return nil
}

// checkReps returns nil when reps is in range, otherwise a *ValidationError for field.
func checkReps(field string, reps int) error {
	if reps < minReps || reps > maxReps {
		return invalid(field, "is out of range")
	}
	return nil
}

// checkTarget checks the target t at the path field. It returns nil or the
// first broken rule as a *ValidationError.
func checkTarget(field string, t Target) error {
	if t.Sets < 1 || t.Sets > maxTargetSets {
		return invalid(field+".sets", "is out of range")
	}
	if err := checkReps(field+".reps_min", t.RepsMin); err != nil {
		return err
	}
	if err := checkReps(field+".reps_max", t.RepsMax); err != nil {
		return err
	}
	if t.RepsMin > t.RepsMax {
		return invalid(field+".reps_max", "must not be below reps_min")
	}
	return nil
}

// checkOptionalTarget is checkTarget for an entry's target, which may be nil.
// It returns nil or a *ValidationError under field.
func checkOptionalTarget(field string, t *Target) error {
	if t == nil {
		return nil
	}
	return checkTarget(field, *t)
}

// checkRef checks the key and exercise shared by entries and program items.
// seen collects the keys, so a repeated one is refused (a key is a React key on
// the device). It returns nil or a *ValidationError under field.
func checkRef(field, key, exerciseID, name string, seen map[string]bool) error {
	if !hasID(key, keyPrefix) || seen[key] {
		return invalid(field+".key", "is not a valid, unused key")
	}
	seen[key] = true
	if !validID(exerciseID) {
		return invalid(field+".exercise_id", "is not a valid exercise ID")
	}
	return checkName(field+".exercise_name", name)
}

// checkSet checks one performed set at the path field against the clock now.
// It returns nil or a *ValidationError.
func checkSet(field string, s Set, now time.Time) error {
	if err := checkReps(field+".reps", s.Reps); err != nil {
		return err
	}
	// 0.25 is exact in binary, so Mod has no rounding noise.
	if s.WeightKg < 0 || s.WeightKg > maxWeightKg || math.Mod(s.WeightKg, weightStepKg) != 0 {
		return invalid(field+".weight_kg", "is out of range")
	}
	return checkTime(field+".logged_at", s.LoggedAt, now)
}

// checkEntry checks one entry and its sets. field is its path, seen the keys so
// far and now the clock. It returns nil or a *ValidationError.
func checkEntry(field string, e Entry, seen map[string]bool, now time.Time) error {
	if err := checkRef(field, e.Key, e.ExerciseID, e.ExerciseName, seen); err != nil {
		return err
	}
	if err := checkOptionalTarget(field+".target", e.Target); err != nil {
		return err
	}
	if len(e.Sets) == 0 || len(e.Sets) > maxSets {
		return invalid(field+".sets", "has a wrong number of sets")
	}
	for i, s := range e.Sets {
		if err := checkSet(fmt.Sprintf("%s.sets[%d]", field, i), s, now); err != nil {
			return err
		}
	}
	return nil
}

// checkProgramRef checks the optional source program of a workout: ID and name
// come together or not at all. It returns nil or a *ValidationError.
func checkProgramRef(id, name string) error {
	if id == "" && name == "" {
		return nil
	}
	if !hasID(id, programPrefix) {
		return invalid("program_id", "is not a valid program ID")
	}
	return checkName("program_name", name)
}

// Validate checks a finished workout. now is the server clock. It returns the
// first broken rule as a *ValidationError, otherwise nil.
func (w Workout) Validate(now time.Time) error {
	if !hasID(w.ID, workoutPrefix) {
		return invalid("id", "is not a valid workout ID")
	}
	if err := checkTime("started_at", w.StartedAt, now); err != nil {
		return err
	}
	if err := checkTime("finished_at", w.FinishedAt, now); err != nil {
		return err
	}
	if w.FinishedAt < w.StartedAt {
		return invalid("finished_at", "must not be before started_at")
	}
	if err := checkProgramRef(w.ProgramID, w.ProgramName); err != nil {
		return err
	}
	if len(w.Entries) == 0 || len(w.Entries) > maxEntries {
		return invalid("entries", "has a wrong number of entries")
	}
	seen := map[string]bool{}
	for i, e := range w.Entries {
		if err := checkEntry(fmt.Sprintf("entries[%d]", i), e, seen, now); err != nil {
			return err
		}
	}
	return nil
}

// checkItem checks one program item at the path field; seen holds the keys so
// far. It returns nil or a *ValidationError.
func checkItem(field string, it PlannedExercise, seen map[string]bool) error {
	if err := checkRef(field, it.Key, it.ExerciseID, it.ExerciseName, seen); err != nil {
		return err
	}
	return checkTarget(field+".target", it.Target)
}

// Validate checks a program or a tombstone. A tombstone needs only its ID and
// time. now is the server clock. It returns the first broken rule as a
// *ValidationError, otherwise nil.
func (p Program) Validate(now time.Time) error {
	if !hasID(p.ID, programPrefix) {
		return invalid("id", "is not a valid program ID")
	}
	if err := checkTime("updated_at", p.UpdatedAt, now); err != nil {
		return err
	}
	if p.Deleted {
		return nil
	}
	if err := checkName("name", p.Name); err != nil {
		return err
	}
	if len(p.Items) == 0 || len(p.Items) > maxItems {
		return invalid("items", "has a wrong number of items")
	}
	seen := map[string]bool{}
	for i, it := range p.Items {
		if err := checkItem(fmt.Sprintf("items[%d]", i), it, seen); err != nil {
			return err
		}
	}
	return nil
}
