package httpapi

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"personaltrainer/api/internal/auth"
)

// Names of the cookie that holds the session token.
const (
	// A browser accepts a "__Host-" cookie only over HTTPS, with Secure, Path=/
	// and no Domain. So a subdomain or a plain-http page cannot plant one.
	secureSessionCookie = "__Host-session"
	// plainSessionCookie is for COOKIE_SECURE=0, where the prefix is refused.
	plainSessionCookie = "session"
)

// loginsPerAddress caps sign-ins per minute from one address, over all names.
const loginsPerAddress = 20

// credentialsRequest is the JSON of sign-up and sign-in.
type credentialsRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

// passwordRequest is the JSON that confirms a dangerous action.
type passwordRequest struct {
	Password string `json:"password"`
}

// userResponse is the public part of an account.
type userResponse struct {
	ID       string `json:"id"`
	Username string `json:"username"`
}

// userHandler is a handler that needs a signed-in user. The user arrives as an
// argument, so the compiler checks it is there (a context value would not).
type userHandler func(w http.ResponseWriter, r *http.Request, u auth.User)

// requireUser turns next into a handler that answers 401 without a valid
// session. It sends the cookie again when the session was extended.
func (h *handlers) requireUser(next userHandler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		token := h.sessionToken(r)
		u, extended, err := h.Accounts.Authenticate(r.Context(), token)
		if errors.Is(err, auth.ErrUnauthorized) && token != "" {
			// A dead cookie would be sent with every request until it expired.
			h.clearSession(w)
		}
		if err != nil {
			respondError(w, r, h.log, err)
			return
		}
		if extended {
			h.setSession(w, token)
		}
		next(w, r, u)
	}
}

// cookieName returns the name that matches the SecureCookie setting.
func (h *handlers) cookieName() string {
	if h.SecureCookie {
		return secureSessionCookie
	}
	return plainSessionCookie
}

// sessionToken returns the token of the request's session cookie, or "".
func (h *handlers) sessionToken(r *http.Request) string {
	c, err := r.Cookie(h.cookieName())
	if err != nil {
		return ""
	}
	return c.Value
}

// cookie builds the session cookie. HttpOnly: scripts cannot read it, so XSS
// cannot copy the token. SameSite=Lax: other sites' requests do not send it.
// maxAge is in seconds; a negative value deletes the cookie.
func (h *handlers) cookie(token string, maxAge int) *http.Cookie {
	return &http.Cookie{
		Name:     h.cookieName(),
		Value:    token,
		Path:     "/",
		MaxAge:   maxAge,
		HttpOnly: true,
		Secure:   h.SecureCookie,
		SameSite: http.SameSiteLaxMode,
	}
}

// setSession sends the session cookie with the given token.
func (h *handlers) setSession(w http.ResponseWriter, token string) {
	w.Header().Set("Cache-Control", "no-store")
	http.SetCookie(w, h.cookie(token, int(auth.SessionTTL.Seconds())))
}

// clearSession tells the browser to delete the session cookie.
func (h *handlers) clearSession(w http.ResponseWriter) {
	http.SetCookie(w, h.cookie("", -1))
}

// allow counts one attempt for key. When the limit is reached it answers 429
// and returns false.
func (h *handlers) allow(w http.ResponseWriter, key string) bool {
	return h.answerLimit(w, h.Attempts.Allow(key))
}

// allowUpTo is allow with its own limit for this key.
func (h *handlers) allowUpTo(w http.ResponseWriter, key string, limit int) bool {
	return h.answerLimit(w, h.Attempts.AllowUpTo(key, limit))
}

// answerLimit returns allowed, and answers 429 when it is false.
func (h *handlers) answerLimit(w http.ResponseWriter, allowed bool) bool {
	if allowed {
		return true
	}
	w.Header().Set("Retry-After", "60")
	writeError(w, http.StatusTooManyRequests, errorDetail{Code: "rate_limited", Message: "too many attempts, wait a minute"})
	return false
}

// allowLogin applies both limits of a sign-in. The address comes first, so one
// client cannot try (and hash) an endless list of names; the second key slows
// guessing the password of one name.
func (h *handlers) allowLogin(w http.ResponseWriter, r *http.Request, username string) bool {
	address := h.clientIP(r)
	return h.allowUpTo(w, "login-ip|"+address, loginsPerAddress) && h.allow(w, loginKey(address, username))
}

// loginKey is the rate-limit key of a sign-in: address and name, cut short so a
// huge name cannot fill the limiter's memory.
func loginKey(address, username string) string {
	name := strings.ToLower(strings.TrimSpace(username))
	return "login|" + address + "|" + name[:min(len(name), auth.MaxUsernameLen)]
}

// signUp handles POST /auth/signup: 201 with a session cookie.
func (h *handlers) signUp(w http.ResponseWriter, r *http.Request) {
	if !h.AllowSignup {
		writeError(w, http.StatusForbidden, errorDetail{Code: "signup_closed", Message: "sign-up is closed"})
		return
	}
	if !h.allow(w, "signup|"+h.clientIP(r)) {
		return
	}
	var req credentialsRequest
	if err := decodeJSON(w, r, &req); err != nil {
		respondError(w, r, h.log, err)
		return
	}
	u, token, err := h.Accounts.SignUp(r.Context(), req.Username, req.Password)
	if err != nil {
		respondError(w, r, h.log, err)
		return
	}
	h.setSession(w, token)
	writeJSON(w, http.StatusCreated, userResponse{ID: u.ID, Username: u.Username})
}

// login handles POST /auth/login: 200 with a session cookie.
func (h *handlers) login(w http.ResponseWriter, r *http.Request) {
	var req credentialsRequest
	if err := decodeJSON(w, r, &req); err != nil {
		respondError(w, r, h.log, err)
		return
	}
	if !h.allowLogin(w, r, req.Username) {
		return
	}
	u, token, err := h.Accounts.Login(r.Context(), req.Username, req.Password)
	if err != nil {
		respondError(w, r, h.log, err)
		return
	}
	// The new cookie replaces the old one, so end the session it pointed to.
	if err := h.Accounts.Logout(r.Context(), h.sessionToken(r)); err != nil {
		respondError(w, r, h.log, err)
		return
	}
	h.setSession(w, token)
	writeJSON(w, http.StatusOK, userResponse{ID: u.ID, Username: u.Username})
}

// deleteData removes what userID stored. PostgreSQL has already done it by
// CASCADE; this is for the memory store, which has none.
func (h *handlers) deleteData(ctx context.Context, userID string) error {
	if err := h.Profiles.Delete(ctx, userID); err != nil {
		return err
	}
	return h.Training.DeleteAll(ctx, userID)
}

// logout handles POST /auth/logout: it ends this session and answers 204, also
// when there was none.
func (h *handlers) logout(w http.ResponseWriter, r *http.Request) {
	if err := h.Accounts.Logout(r.Context(), h.sessionToken(r)); err != nil {
		respondError(w, r, h.log, err)
		return
	}
	h.clearSession(w)
	w.WriteHeader(http.StatusNoContent)
}

// logoutAll handles POST /auth/logout-all: it ends every session of u.
func (h *handlers) logoutAll(w http.ResponseWriter, r *http.Request, u auth.User) {
	if err := h.Accounts.LogoutAll(r.Context(), u.ID); err != nil {
		respondError(w, r, h.log, err)
		return
	}
	h.clearSession(w)
	w.WriteHeader(http.StatusNoContent)
}

// getMe handles GET /me.
func (h *handlers) getMe(w http.ResponseWriter, _ *http.Request, u auth.User) {
	writeJSON(w, http.StatusOK, userResponse{ID: u.ID, Username: u.Username})
}

// deleteAccount handles POST /me/delete. The password is asked again, so a
// borrowed session cannot destroy the account. A wrong one is 403, not 401:
// the session is still good.
func (h *handlers) deleteAccount(w http.ResponseWriter, r *http.Request, u auth.User) {
	if !h.allow(w, "delete|"+u.ID) {
		return
	}
	var req passwordRequest
	if err := decodeJSON(w, r, &req); err != nil {
		respondError(w, r, h.log, err)
		return
	}
	err := h.Accounts.CheckPassword(r.Context(), u, req.Password)
	if errors.Is(err, auth.ErrBadCredentials) {
		writeFieldError(w, http.StatusForbidden, "wrong_password", "password", "wrong password")
		return
	}
	if err != nil {
		respondError(w, r, h.log, err)
		return
	}
	// The account first: PostgreSQL removes the profile and training log in the same statement
	// (CASCADE), so a failure cannot leave an account that lost its data.
	if err := h.Accounts.DeleteUser(r.Context(), u.ID); err != nil {
		respondError(w, r, h.log, err)
		return
	}
	if err := h.deleteData(r.Context(), u.ID); err != nil {
		respondError(w, r, h.log, err)
		return
	}
	h.clearSession(w)
	w.WriteHeader(http.StatusNoContent)
}
