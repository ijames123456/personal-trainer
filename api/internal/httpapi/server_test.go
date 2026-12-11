package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"personaltrainer/api/internal/auth"
	"personaltrainer/api/internal/profile"
	"personaltrainer/api/internal/workout"
)

// newTestHandler returns the full handler (routes and middleware) on an empty
// in-memory repository, and the buffer that receives its logs.
// t is the test handle; the repo argument replaces the default repository when not nil.
func newTestHandler(t *testing.T, repo workout.Repository) (http.Handler, *bytes.Buffer) {
	t.Helper()
	logs := &bytes.Buffer{}
	log := slog.New(slog.NewTextHandler(logs, &slog.HandlerOptions{Level: slog.LevelDebug}))
	return NewHandler(testDeps(repo), log), logs
}

// testDeps wires memory repositories behind the exercise repository repo, with
// sign-up open and a generous attempt limit.
func testDeps(repo workout.Repository) Deps {
	if repo == nil {
		repo = workout.NewMemoryRepository()
	}
	return Deps{
		Exercises:    workout.NewService(repo),
		Training:     workout.NewTrainingService(workout.NewMemoryTrainingRepository(), time.Now),
		Accounts:     auth.NewService(auth.NewMemoryRepository(), auth.NewHasher(), time.Now),
		Profiles:     profile.NewService(profile.NewMemoryRepository(), time.Now),
		Attempts:     auth.NewLimiter(100, time.Minute, time.Now),
		AllowSignup:  true,
		SecureCookie: true,
	}
}

// signedIn signs a synthetic account up on h and returns a handler that sends
// its session cookie with every request, for tests about something else.
func signedIn(t *testing.T, h http.Handler) http.Handler {
	t.Helper()
	cookie := signUp(t, h, "tester")
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		r.AddCookie(cookie)
		h.ServeHTTP(w, r)
	})
}

// handlerWithUser builds the handler on deps and signs one account up on it.
func handlerWithUser(t *testing.T, deps Deps) (http.Handler, *http.Cookie) {
	t.Helper()
	h := NewHandler(deps, slog.New(slog.NewTextHandler(io.Discard, nil)))
	return h, signUp(t, h, "ann")
}

// send runs one request against h without a network and returns the recorded answer.
// body may be empty; contentType is only set when it is not empty.
func send(h http.Handler, method, target, body, contentType string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, target, strings.NewReader(body))
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

// decodeError reads the error envelope from rec and fails the test (t) if the
// body is not one. It returns the inner detail.
func decodeError(t *testing.T, rec *httptest.ResponseRecorder) errorDetail {
	t.Helper()
	var body errorBody
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("body is not an error envelope: %q", rec.Body.String())
	}
	return body.Error
}

// createLegs posts a valid "Squat"/"legs" exercise to h and returns the decoded
// answer. It fails the test (t) unless the status is 201.
func createLegs(t *testing.T, h http.Handler) exerciseResponse {
	t.Helper()
	rec := send(h, "POST", "/exercises", `{"name":"Squat","group":"legs"}`, "application/json")
	if rec.Code != http.StatusCreated {
		t.Fatalf("want 201, got %d: %s", rec.Code, rec.Body)
	}
	var got exerciseResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	return got
}

// TestCreateExercise checks the happy path: 201, Location, body shape, server-made ID.
func TestCreateExercise(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	h = signedIn(t, h)
	got := createLegs(t, h)
	if got.Name != "Squat" || got.Group != "legs" || !strings.HasPrefix(got.ID, "e_") {
		t.Fatalf("unexpected body %+v", got)
	}
	rec := send(h, "POST", "/exercises", `{"name":"Squat","group":"legs"}`, "application/json")
	if rec.Header().Get("Location") != "/exercises/"+decodeID(t, rec) {
		t.Fatalf("bad Location %q", rec.Header().Get("Location"))
	}
	if rec.Header().Get("X-Request-ID") == "" {
		t.Fatal("missing X-Request-ID")
	}
}

// decodeID returns the ID in the exercise JSON recorded in rec; t is the test handle.
func decodeID(t *testing.T, rec *httptest.ResponseRecorder) string {
	t.Helper()
	var got exerciseResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	return got.ID
}

// TestCreateExerciseRejects checks every way a create request can be wrong.
// The expected code and field prove the mapping; the leak check proves the
// body carries no text from the request or from internals.
func TestCreateExerciseRejects(t *testing.T) {
	tests := []struct {
		name, body, contentType string
		wantStatus              int
		wantCode, wantField     string
	}{
		{"blank name", `{"name":"  ","group":"legs"}`, "application/json", 400, "validation", "name"},
		{"unknown group", `{"name":"Squat","group":"neck"}`, "application/json", 400, "validation", "group"},
		{"missing group", `{"name":"Squat"}`, "application/json", 400, "validation", "group"},
		{"unknown field", `{"owner":"e_x","name":"Squat","group":"legs"}`, "application/json", 400, "invalid_json", ""},
		{"malformed client ID", `{"id":"e_x","name":"Squat","group":"legs"}`, "application/json", 400, "validation", "id"},
		{"trailing data", `{"name":"Squat","group":"legs"} {}`, "application/json", 400, "invalid_json", ""},
		{"malformed json", `{"name":`, "application/json", 400, "invalid_json", ""},
		{"empty body", ``, "application/json", 400, "invalid_json", ""},
		{"wrong type for field", `{"name":5,"group":"legs"}`, "application/json", 400, "invalid_json", ""},
		{"content type missing", `{"name":"Squat","group":"legs"}`, "", 415, "unsupported_media_type", ""},
		{"content type text/plain", `{"name":"Squat","group":"legs"}`, "text/plain", 415, "unsupported_media_type", ""},
		{"content type with charset is fine for json but body is too big",
			`{"name":"` + strings.Repeat("a", maxBodyBytes) + `","group":"legs"}`, "application/json; charset=utf-8", 413, "too_large", ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			h, _ := newTestHandler(t, nil)
			h = signedIn(t, h)
			rec := send(h, "POST", "/exercises", tt.body, tt.contentType)
			d := decodeError(t, rec)
			if rec.Code != tt.wantStatus || d.Code != tt.wantCode || d.Field != tt.wantField {
				t.Fatalf("want %d %s %q, got %d %+v", tt.wantStatus, tt.wantCode, tt.wantField, rec.Code, d)
			}
			if strings.Contains(rec.Body.String(), "e_x") || strings.Contains(rec.Body.String(), "json:") {
				t.Fatalf("body leaks request or decoder text: %s", rec.Body)
			}
		})
	}
}

// TestGetExercise checks 200 for a stored ID, 404 for a well-formed missing ID
// and 400 for a malformed ID, which must not be echoed back.
func TestGetExercise(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	h = signedIn(t, h)
	created := createLegs(t, h)

	rec := send(h, "GET", "/exercises/"+created.ID, "", "")
	if rec.Code != http.StatusOK || decodeID(t, rec) != created.ID {
		t.Fatalf("want 200 with the exercise, got %d %s", rec.Code, rec.Body)
	}

	missing := "/exercises/e_" + strings.Repeat("0", 32)
	if rec := send(h, "GET", missing, "", ""); rec.Code != http.StatusNotFound || decodeError(t, rec).Code != "not_found" {
		t.Fatalf("want 404 not_found, got %d %s", rec.Code, rec.Body)
	}

	rec = send(h, "GET", "/exercises/not-an-id-SECRET", "", "")
	if rec.Code != http.StatusBadRequest || decodeError(t, rec).Field != "id" {
		t.Fatalf("want 400 on id, got %d %s", rec.Code, rec.Body)
	}
	if strings.Contains(rec.Body.String(), "SECRET") {
		t.Fatalf("body echoes the id: %s", rec.Body)
	}
}

// TestListExercises is the lesson's exercise: only the asked group, "items" is
// never null, and a missing or unknown group is a 400.
func TestListExercises(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	h = signedIn(t, h)
	createLegs(t, h)
	send(h, "POST", "/exercises", `{"name":"Bench press","group":"chest"}`, "application/json")

	rec := send(h, "GET", "/exercises?group=legs", "", "")
	var list listResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil || rec.Code != 200 || len(list.Items) != 1 || list.Items[0].Group != "legs" {
		t.Fatalf("want one legs item, got %d %s", rec.Code, rec.Body)
	}

	rec = send(h, "GET", "/exercises?group=core", "", "")
	if rec.Code != 200 || strings.TrimSpace(rec.Body.String()) != `{"items":[]}` {
		t.Fatalf(`want {"items":[]}, got %d %s`, rec.Code, rec.Body)
	}

	for _, target := range []string{"/exercises", "/exercises?group=neck", "/exercises?group="} {
		rec = send(h, "GET", target, "", "")
		if rec.Code != 400 || decodeError(t, rec).Field != "group" {
			t.Fatalf("%s: want 400 on group, got %d %s", target, rec.Code, rec.Body)
		}
	}
}

// TestMethodNotAllowed checks the mux answers 405 with an Allow header for a
// known path with the wrong method. The mux's own body is plain text, not our envelope.
func TestMethodNotAllowed(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	rec := send(h, "DELETE", "/exercises", "", "")
	if rec.Code != http.StatusMethodNotAllowed || rec.Header().Get("Allow") == "" {
		t.Fatalf("want 405 with Allow, got %d %v", rec.Code, rec.Header())
	}
}

// brokenRepo is a Repository whose every call fails with an error carrying a secret.
type brokenRepo struct{ workout.Repository }

// errSecret stands for an internal cause the client must never see.
var errSecret = errors.New("backend refused connection: hunter2")

// Save fails with errSecret.
func (brokenRepo) Save(context.Context, workout.Exercise) error { return errSecret }

// TestInternalErrorDoesNotLeak checks that a storage failure is a generic 500 for
// the client while the log keeps the real cause and the request ID.
func TestInternalErrorDoesNotLeak(t *testing.T) {
	h, logs := newTestHandler(t, brokenRepo{workout.NewMemoryRepository()})
	h = signedIn(t, h)
	rec := send(h, "POST", "/exercises", `{"name":"Squat","group":"legs"}`, "application/json")
	if rec.Code != 500 || decodeError(t, rec).Code != "internal" {
		t.Fatalf("want 500 internal, got %d %s", rec.Code, rec.Body)
	}
	if strings.Contains(rec.Body.String(), "hunter2") {
		t.Fatalf("client body leaks the cause: %s", rec.Body)
	}
	// The access log line also has the request ID, so check the error line itself.
	errLine := ""
	for _, line := range strings.Split(logs.String(), "\n") {
		if strings.Contains(line, "request failed") {
			errLine = line
		}
	}
	if !strings.Contains(errLine, "hunter2") || !strings.Contains(errLine, rec.Header().Get("X-Request-ID")) {
		t.Fatalf("error line lacks the real cause or the request ID: %q", errLine)
	}
}

// TestClientCancelIsNotAServerError checks that a request whose context is
// already cancelled (the client hung up) is logged as 499 without an error line.
func TestClientCancelIsNotAServerError(t *testing.T) {
	h, logs := newTestHandler(t, nil)
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	req := httptest.NewRequest("GET", "/exercises?group=legs", nil).WithContext(ctx)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != statusClientClosed || decodeError(t, rec).Code != "canceled" {
		t.Fatalf("want 499 canceled, got %d %s", rec.Code, rec.Body)
	}
	if strings.Contains(logs.String(), "level=ERROR") || !strings.Contains(logs.String(), "request canceled by client") {
		t.Fatalf("want a debug line and no error line, got: %s", logs)
	}
}

// cancelRepo is a Repository that returns context.Canceled although the request
// context is alive, as a cancelled inner context would.
type cancelRepo struct{ workout.Repository }

// Save returns context.Canceled.
func (cancelRepo) Save(context.Context, workout.Exercise) error { return context.Canceled }

// TestInnerCancelIsStillAServerError checks that Canceled with a live request
// context is a 500 with an error log line, not a quiet 499.
func TestInnerCancelIsStillAServerError(t *testing.T) {
	h, logs := newTestHandler(t, cancelRepo{workout.NewMemoryRepository()})
	h = signedIn(t, h)
	rec := send(h, "POST", "/exercises", `{"name":"Squat","group":"legs"}`, "application/json")
	if rec.Code != 500 || decodeError(t, rec).Code != "internal" || !strings.Contains(logs.String(), "level=ERROR") {
		t.Fatalf("want 500 internal with an error line, got %d %s / %s", rec.Code, rec.Body, logs)
	}
}

// TestUnknownPathIsPlainText documents that the mux answers 404 itself, with a
// plain-text body and not our error envelope.
func TestUnknownPathIsPlainText(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	rec := send(h, "GET", "/nope", "", "")
	if rec.Code != http.StatusNotFound || strings.HasPrefix(rec.Header().Get("Content-Type"), "application/json") {
		t.Fatalf("want a plain 404, got %d %v", rec.Code, rec.Header())
	}
}

// TestPanicBecomes500 checks that a panicking handler gives a 500, the log
// records it with the request ID, and the same chain keeps serving afterwards.
func TestPanicBecomes500(t *testing.T) {
	logs := &bytes.Buffer{}
	log := slog.New(slog.NewTextHandler(logs, nil))
	boom := http.HandlerFunc(func(http.ResponseWriter, *http.Request) { panic("kaboom") })
	h := requestID(logRequests(log, recoverPanic(log, boom)))

	rec := send(h, "GET", "/", "", "")
	if rec.Code != 500 || decodeError(t, rec).Code != "internal" || strings.Contains(rec.Body.String(), "kaboom") {
		t.Fatalf("want a generic 500, got %d %s", rec.Code, rec.Body)
	}
	if !strings.Contains(logs.String(), "kaboom") || !strings.Contains(logs.String(), rec.Header().Get("X-Request-ID")) {
		t.Fatalf("log lacks the panic or the request ID: %s", logs)
	}
	if !strings.Contains(logs.String(), "status=500") {
		t.Fatalf("access log did not see the 500: %s", logs)
	}
	if send(h, "GET", "/", "", "").Code != 500 {
		t.Fatal("chain stopped working after a panic")
	}
}

// TestLogsHideRequestData checks the access log has the route pattern but never
// the query string, the body or the path ID.
func TestLogsHideRequestData(t *testing.T) {
	h, logs := newTestHandler(t, nil)
	h = signedIn(t, h)
	created := createLegs(t, h)
	send(h, "POST", "/exercises?secretquery=1", `{"name":"BODYSECRET","group":"legs"}`, "application/json")
	send(h, "GET", "/exercises/"+created.ID, "", "")

	out := logs.String()
	for _, banned := range []string{"secretquery", "BODYSECRET", created.ID} {
		if strings.Contains(out, banned) {
			t.Fatalf("log contains %q: %s", banned, out)
		}
	}
	if !strings.Contains(out, `pattern="GET /exercises/{id}"`) {
		t.Fatalf("log lacks the route pattern: %s", out)
	}
}

// TestIgnoresIncomingRequestID checks that a client cannot choose the request ID.
func TestIgnoresIncomingRequestID(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	req := httptest.NewRequest("GET", "/exercises?group=legs", nil)
	req.Header.Set("X-Request-ID", "forged")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if got := rec.Header().Get("X-Request-ID"); got == "" || got == "forged" {
		t.Fatalf("bad request ID %q", got)
	}
}
