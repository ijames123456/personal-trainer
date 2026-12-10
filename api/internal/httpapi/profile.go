package httpapi

import (
	"net/http"
	"time"

	"personaltrainer/api/internal/auth"
	"personaltrainer/api/internal/profile"
)

// profileBody is the JSON of the stored profile, in requests and answers.
// saved_at is the device's save time in milliseconds since 1970.
type profileBody struct {
	WeightKg      float64 `json:"weight_kg"`
	HeightCm      float64 `json:"height_cm"`
	BirthYear     int     `json:"birth_year"`
	Sex           string  `json:"sex"`
	ActivityLevel string  `json:"activity_level"`
	Goal          string  `json:"goal"`
	SavedAt       int64   `json:"saved_at"`
}

// input converts the JSON to the domain input. An unknown activity name becomes
// 0, which profile.New reports together with the other bad fields.
func (b profileBody) input() profile.Input {
	activity, _ := profile.ParseActivityLevel(b.ActivityLevel)
	return profile.Input{
		WeightKg:  b.WeightKg,
		HeightCm:  b.HeightCm,
		BirthYear: b.BirthYear,
		Sex:       profile.Sex(b.Sex),
		Activity:  activity,
		Goal:      profile.Goal(b.Goal),
	}
}

// toProfileBody converts a stored record to its JSON shape.
func toProfileBody(rec profile.Record) profileBody {
	p := rec.Profile
	return profileBody{
		WeightKg:      p.WeightKg(),
		HeightCm:      p.HeightCm(),
		BirthYear:     p.BirthYear(),
		Sex:           string(p.Sex()),
		ActivityLevel: p.Activity().String(),
		Goal:          string(p.Goal()),
		SavedAt:       rec.SavedAt.UnixMilli(),
	}
}

// getProfile handles GET /me/profile. The owner is the signed-in user: there is
// no ID in the URL, so nobody can ask for someone else's.
func (h *handlers) getProfile(w http.ResponseWriter, r *http.Request, u auth.User) {
	rec, err := h.Profiles.Get(r.Context(), u.ID)
	if err != nil {
		respondError(w, r, h.log, err)
		return
	}
	writeJSON(w, http.StatusOK, toProfileBody(rec))
}

// putProfile handles PUT /me/profile. It answers 200 with the profile that won,
// which is the stored one when the sent one is not newer.
func (h *handlers) putProfile(w http.ResponseWriter, r *http.Request, u auth.User) {
	var req profileBody
	if err := decodeJSON(w, r, &req); err != nil {
		respondError(w, r, h.log, err)
		return
	}
	rec, err := h.Profiles.Save(r.Context(), u.ID, req.input(), time.UnixMilli(req.SavedAt))
	if err != nil {
		respondError(w, r, h.log, err)
		return
	}
	writeJSON(w, http.StatusOK, toProfileBody(rec))
}
