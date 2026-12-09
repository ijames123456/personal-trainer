package profile

import "fmt"

// Sex is the value the energy formula uses. "unspecified" is an explicit choice;
// an empty string is not valid, so a forgotten field is never read as a choice.
type Sex string

// The accepted values of Sex. Matching is case-sensitive.
const (
	Male        Sex = "male"
	Female      Sex = "female"
	Unspecified Sex = "unspecified"
)

// Goal is what the user wants to do with body weight.
type Goal string

// The accepted values of Goal.
const (
	Lose     Goal = "lose"
	Maintain Goal = "maintain"
	Gain     Goal = "gain"
)

// knownSexes and knownGoals are only used for membership checks.
var (
	knownSexes = map[Sex]struct{}{Male: {}, Female: {}, Unspecified: {}}
	knownGoals = map[Goal]struct{}{Lose: {}, Maintain: {}, Gain: {}}
)

// ActivityLevel is an int enum built with iota. The blank first constant makes
// the zero value 0 mean "not set", and it is never valid. Like a C# enum, Go does
// not stop ActivityLevel(42) from compiling, so validation must still check the range.
type ActivityLevel int

// The accepted values of ActivityLevel, from 1 (little movement) to 5.
const (
	_ ActivityLevel = iota // 0 = not set
	Sedentary
	Light
	Moderate
	Active
	VeryActive
)

// activityNames is indexed by ActivityLevel, so index 0 is unused.
var activityNames = [...]string{"", "sedentary", "light", "moderate", "active", "very_active"}

// valid reports whether a is one of the five real levels.
func (a ActivityLevel) valid() bool { return a >= Sedentary && a <= VeryActive }

// String implements fmt.Stringer. It returns the snake_case name, or
// "ActivityLevel(n)" for a value that is not a real level.
func (a ActivityLevel) String() string {
	if !a.valid() {
		return fmt.Sprintf("ActivityLevel(%d)", int(a))
	}
	return activityNames[a]
}

// ParseActivityLevel turns a name such as "light" back into an ActivityLevel.
// It returns a *ValidationError for field activity_level when s is unknown; the
// message never repeats s.
func ParseActivityLevel(s string) (ActivityLevel, error) {
	for a := Sedentary; a <= VeryActive; a++ {
		if activityNames[a] == s {
			return a, nil
		}
	}
	return 0, &ValidationError{Field: "activity_level", Message: "must be one of sedentary, light, moderate, active, very_active"}
}

// checkSex returns nil when s is a known Sex, otherwise a *ValidationError.
func checkSex(s Sex) error {
	if _, ok := knownSexes[s]; !ok {
		return &ValidationError{Field: "sex", Message: "must be one of male, female, unspecified"}
	}
	return nil
}

// checkGoal returns nil when g is a known Goal, otherwise a *ValidationError.
func checkGoal(g Goal) error {
	if _, ok := knownGoals[g]; !ok {
		return &ValidationError{Field: "goal", Message: "must be one of lose, maintain, gain"}
	}
	return nil
}

// checkActivity returns nil when a is one of the five levels, otherwise a *ValidationError.
func checkActivity(a ActivityLevel) error {
	if !a.valid() {
		return &ValidationError{Field: "activity_level", Message: "must be one of sedentary, light, moderate, active, very_active"}
	}
	return nil
}
