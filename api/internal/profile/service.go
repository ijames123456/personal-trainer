package profile

import (
	"context"
	"errors"
	"time"
)

// MaxClockSkew is how far ahead of the server a device clock may be. Without a
// limit, a device with a wrong clock would win every conflict for ever.
const MaxClockSkew = 24 * time.Hour

// ErrNotFound means the user has no stored profile.
var ErrNotFound = errors.New("profile not found")

// Record is a stored profile and the time the device saved it.
// SavedAt has millisecond precision, like the web app.
// Never format or log a Record: it holds health data.
type Record struct {
	Profile Profile
	SavedAt time.Time
}

// Repository is the storage the Service needs. userID is the owner; every
// method touches that user's profile only.
type Repository interface {
	// Get returns the user's record, or an error wrapping ErrNotFound.
	Get(ctx context.Context, userID string) (Record, error)
	// PutIfNewer stores rec unless the stored record is as new or newer
	// ("last writer wins"; a tie keeps the stored one). It returns the record
	// that is stored afterwards. The check and the write are one step.
	PutIfNewer(ctx context.Context, userID string, rec Record) (Record, error)
	// Delete removes the user's record. A missing record is no error.
	Delete(ctx context.Context, userID string) error
}

// Service holds the use cases of the stored profile.
type Service struct {
	repo Repository
	now  func() time.Time
}

// NewService returns a Service. repo stores the data; now is the clock.
func NewService(repo Repository, now func() time.Time) *Service {
	return &Service{repo: repo, now: now}
}

// Get returns the user's record, or an error wrapping ErrNotFound.
func (s *Service) Get(ctx context.Context, userID string) (Record, error) {
	return s.repo.Get(ctx, userID)
}

// Save validates in and stores it unless a newer profile is already there.
// savedAt is the device's save time. It returns the winning record, or an error
// that joins one *ValidationError per bad field (saved_at included).
func (s *Service) Save(ctx context.Context, userID string, in Input, savedAt time.Time) (Record, error) {
	now := s.now()
	p, err := New(in, now)
	if err := errors.Join(err, checkSavedAt(savedAt, now)); err != nil {
		return Record{}, err
	}
	return s.repo.PutIfNewer(ctx, userID, Record{Profile: p, SavedAt: savedAt})
}

// Delete removes the user's profile.
func (s *Service) Delete(ctx context.Context, userID string) error {
	return s.repo.Delete(ctx, userID)
}

// checkSavedAt returns nil when savedAt is after 1970 and not too far ahead of
// now, otherwise a *ValidationError.
func checkSavedAt(savedAt, now time.Time) error {
	if savedAt.UnixMilli() <= 0 || savedAt.After(now.Add(MaxClockSkew)) {
		return &ValidationError{Field: "saved_at", Message: "must be a past time, or at most one day ahead"}
	}
	return nil
}
