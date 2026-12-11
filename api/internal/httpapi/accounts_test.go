package httpapi

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"personaltrainer/api/internal/auth"
	"personaltrainer/api/internal/workout"
)

// testPassword is synthetic.
const testPassword = "correct horse battery"

// syntheticProfile is a valid profile body saved at 2000 ms after 1970.
const syntheticProfile = `{"weight_kg":70,"height_cm":170,"birth_year":1996,"sex":"male","activity_level":"light","goal":"lose","saved_at":2000}`

// sendAs is send with a session cookie; cookie may be nil.
func sendAs(h http.Handler, cookie *http.Cookie, method, target, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, target, strings.NewReader(body))
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	if cookie != nil {
		req.AddCookie(cookie)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

// wantStatus fails t unless rec has the status.
func wantStatus(t *testing.T, rec *httptest.ResponseRecorder, status int) {
	t.Helper()
	if rec.Code != status {
		t.Fatalf("want %d, got %d: %s", status, rec.Code, rec.Body)
	}
}

// signUp creates an account and returns its session cookie.
func signUp(t *testing.T, h http.Handler, name string) *http.Cookie {
	t.Helper()
	rec := sendAs(h, nil, "POST", "/auth/signup", `{"username":"`+name+`","password":"`+testPassword+`"}`)
	wantStatus(t, rec, http.StatusCreated)
	cookies := rec.Result().Cookies()
	if len(cookies) != 1 {
		t.Fatalf("want one cookie, got %d", len(cookies))
	}
	return cookies[0]
}

// TestSessionCookie checks the attributes that protect the token.
func TestSessionCookie(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	c := signUp(t, h, "ann")
	if c.Name != "__Host-session" || !c.HttpOnly || !c.Secure || c.SameSite != http.SameSiteLaxMode || c.Path != "/" || c.MaxAge != 30*24*3600 {
		t.Fatalf("unsafe cookie %+v", c)
	}
}

// TestSignUpErrors checks closed sign-up, a taken name and several bad fields.
func TestSignUpErrors(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	signUp(t, h, "ann")

	rec := sendAs(h, nil, "POST", "/auth/signup", `{"username":"ANN","password":"`+testPassword+`"}`)
	wantStatus(t, rec, http.StatusConflict)
	if d := decodeError(t, rec); d.Code != "conflict" || d.Field != "username" {
		t.Fatalf("unexpected error %+v", d)
	}

	rec = sendAs(h, nil, "POST", "/auth/signup", `{"username":"a","password":"short"}`)
	wantStatus(t, rec, http.StatusBadRequest)
	d := decodeError(t, rec)
	if d.Field != "username" || len(d.Fields) != 2 || d.Fields[1].Field != "password" {
		t.Fatalf("unexpected error %+v", d)
	}

	deps := testDeps(workout.NewMemoryRepository())
	deps.AllowSignup = false
	closed := NewHandler(deps, slog.New(slog.NewTextHandler(io.Discard, nil)))
	rec = sendAs(closed, nil, "POST", "/auth/signup", `{"username":"bob","password":"`+testPassword+`"}`)
	wantStatus(t, rec, http.StatusForbidden)
}

// TestLoginAndLogout checks the whole life of a session.
func TestLoginAndLogout(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	signUp(t, h, "ann")
	rec := sendAs(h, nil, "POST", "/auth/login", `{"username":"ann","password":"wrong password!"}`)
	wantStatus(t, rec, http.StatusUnauthorized)

	rec = sendAs(h, nil, "POST", "/auth/login", `{"username":"ann","password":"`+testPassword+`"}`)
	wantStatus(t, rec, http.StatusOK)
	c := rec.Result().Cookies()[0]
	wantStatus(t, sendAs(h, c, "GET", "/me", ""), http.StatusOK)
	wantStatus(t, sendAs(h, c, "POST", "/auth/logout", ""), http.StatusNoContent)
	wantStatus(t, sendAs(h, c, "GET", "/me", ""), http.StatusUnauthorized)
}

// TestProfileNeedsSessionAndBelongsToIt checks that each user sees their own
// profile only, and that an older save does not replace a newer one.
func TestProfileNeedsSessionAndBelongsToIt(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	wantStatus(t, sendAs(h, nil, "GET", "/me/profile", ""), http.StatusUnauthorized)
	wantStatus(t, sendAs(h, nil, "PUT", "/me/profile", syntheticProfile), http.StatusUnauthorized)

	ann, bob := signUp(t, h, "ann"), signUp(t, h, "bob")
	wantStatus(t, sendAs(h, ann, "PUT", "/me/profile", syntheticProfile), http.StatusOK)
	wantStatus(t, sendAs(h, bob, "GET", "/me/profile", ""), http.StatusNotFound)

	older := strings.Replace(strings.Replace(syntheticProfile, "2000", "1000", 1), `"weight_kg":70`, `"weight_kg":90`, 1)
	rec := sendAs(h, ann, "PUT", "/me/profile", older)
	wantStatus(t, rec, http.StatusOK)
	var got profileBody
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.WeightKg != 70 || got.SavedAt != 2000 || got.ActivityLevel != "light" {
		t.Fatal("the older save won")
	}
}

// TestProfileListsEveryBadField checks the envelope for several fields.
func TestProfileListsEveryBadField(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	ann := signUp(t, h, "ann")
	rec := sendAs(h, ann, "PUT", "/me/profile", `{"weight_kg":1,"height_cm":170,"birth_year":1996,"sex":"male","activity_level":"x","goal":"lose","saved_at":0}`)
	wantStatus(t, rec, http.StatusBadRequest)
	d := decodeError(t, rec)
	names := make([]string, 0, len(d.Fields))
	for _, f := range d.Fields {
		names = append(names, f.Field)
	}
	if got := strings.Join(names, ","); got != "weight_kg,activity_level,saved_at" || d.Field != "weight_kg" {
		t.Fatalf("got %q %+v", got, d)
	}
}

// TestDeleteAccount checks the password gate and that the account is gone.
func TestDeleteAccount(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	ann := signUp(t, h, "ann")
	wantStatus(t, sendAs(h, ann, "PUT", "/me/profile", syntheticProfile), http.StatusOK)

	rec := sendAs(h, ann, "POST", "/me/delete", `{"password":"wrong password!"}`)
	wantStatus(t, rec, http.StatusForbidden)
	wantStatus(t, sendAs(h, ann, "GET", "/me/profile", ""), http.StatusOK)

	wantStatus(t, sendAs(h, ann, "POST", "/me/delete", `{"password":"`+testPassword+`"}`), http.StatusNoContent)
	wantStatus(t, sendAs(h, ann, "GET", "/me", ""), http.StatusUnauthorized)
	again := signUp(t, h, "ann")
	wantStatus(t, sendAs(h, again, "GET", "/me/profile", ""), http.StatusNotFound)
}

// TestLogoutAllEndsEverySession checks the exercise of the lesson.
func TestLogoutAllEndsEverySession(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	first := signUp(t, h, "ann")
	rec := sendAs(h, nil, "POST", "/auth/login", `{"username":"ann","password":"`+testPassword+`"}`)
	second := rec.Result().Cookies()[0]
	wantStatus(t, sendAs(h, second, "POST", "/auth/logout-all", ""), http.StatusNoContent)
	wantStatus(t, sendAs(h, first, "GET", "/me", ""), http.StatusUnauthorized)
}

// TestCrossSiteRequestIsRefused checks the CSRF protection.
func TestCrossSiteRequestIsRefused(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	ann := signUp(t, h, "ann")
	req := httptest.NewRequest("POST", "/auth/logout-all", nil)
	req.Header.Set("Sec-Fetch-Site", "cross-site")
	req.AddCookie(ann)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	wantStatus(t, rec, http.StatusForbidden)
	wantStatus(t, sendAs(h, ann, "GET", "/me", ""), http.StatusOK)
}

// TestLoginIsRateLimited checks the 429 after too many attempts.
func TestLoginIsRateLimited(t *testing.T) {
	deps := testDeps(workout.NewMemoryRepository())
	deps.Attempts = auth.NewLimiter(1, time.Minute, time.Now)
	h := NewHandler(deps, slog.New(slog.NewTextHandler(io.Discard, nil)))
	body := `{"username":"ann","password":"` + testPassword + `"}`
	wantStatus(t, sendAs(h, nil, "POST", "/auth/login", body), http.StatusUnauthorized)
	rec := sendAs(h, nil, "POST", "/auth/login", body)
	wantStatus(t, rec, http.StatusTooManyRequests)
	if rec.Header().Get("Retry-After") == "" {
		t.Fatal("missing Retry-After")
	}
}

// TestLoginIsLimitedPerAddress checks that changing the name does not reset
// the limit of an address.
func TestLoginIsLimitedPerAddress(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	for i := range loginsPerAddress {
		body := `{"username":"name` + strconv.Itoa(i) + `","password":"` + testPassword + `"}`
		wantStatus(t, sendAs(h, nil, "POST", "/auth/login", body), http.StatusUnauthorized)
	}
	rec := sendAs(h, nil, "POST", "/auth/login", `{"username":"another","password":"`+testPassword+`"}`)
	wantStatus(t, rec, http.StatusTooManyRequests)
}

// TestLoginEndsThePreviousSession checks that a replaced cookie stops working,
// and that the answer to it removes it.
func TestLoginEndsThePreviousSession(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	first := signUp(t, h, "ann")
	body := `{"username":"ann","password":"` + testPassword + `"}`
	wantStatus(t, sendAs(h, first, "POST", "/auth/login", body), http.StatusOK)
	rec := sendAs(h, first, "GET", "/me", "")
	wantStatus(t, rec, http.StatusUnauthorized)
	if cookies := rec.Result().Cookies(); len(cookies) != 1 || cookies[0].MaxAge >= 0 {
		t.Fatalf("the dead cookie stays: %v", cookies)
	}
}

// TestLogsHideAccountData checks that no password, cookie, name or profile
// value reaches the log.
func TestLogsHideAccountData(t *testing.T) {
	h, logs := newTestHandler(t, nil)
	ann := signUp(t, h, "logsecretname")
	sendAs(h, ann, "PUT", "/me/profile", strings.Replace(syntheticProfile, `"weight_kg":70`, `"weight_kg":87.125`, 1))
	sendAs(h, ann, "POST", "/me/delete", `{"password":"wrong password!"}`)

	out := logs.String()
	for _, banned := range []string{testPassword, "wrong password", ann.Value, "logsecretname", "87.125"} {
		if strings.Contains(out, banned) {
			t.Fatalf("log contains %q: %s", banned, out)
		}
	}
}
