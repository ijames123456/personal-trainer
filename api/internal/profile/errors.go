package profile

// ValidationError says which field broke a rule. It has the same shape and name
// as workout.ValidationError, but profile does not import workout: the two
// domains stay independent. The message never contains the rejected value,
// because the value is health data.
type ValidationError struct {
	Field   string
	Message string
}

// Error implements the error interface.
// It returns "validation failed: <field> <message>".
func (e *ValidationError) Error() string {
	return "validation failed: " + e.Field + " " + e.Message
}

// Fields lists the field names of every *ValidationError inside err, in order.
// err is usually the result of errors.Join from New, possibly wrapped with %w.
// errors.As would return only the first match, so Fields walks both forms of
// Unwrap itself.
// It returns nil when err holds no *ValidationError.
func Fields(err error) []string {
	var fields []string
	collectFields(err, &fields)
	return fields
}

// collectFields appends the field of every *ValidationError found in err to out.
// err may be nil; out must not be nil. It returns nothing.
func collectFields(err error, out *[]string) {
	switch e := err.(type) {
	case nil:
	case *ValidationError:
		*out = append(*out, e.Field)
	case interface{ Unwrap() error }: // fmt.Errorf("...: %w", err) wraps like this
		collectFields(e.Unwrap(), out)
	case interface{ Unwrap() []error }:
		for _, inner := range e.Unwrap() {
			collectFields(inner, out)
		}
	}
}
