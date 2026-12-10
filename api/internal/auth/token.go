package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
)

// tokenBytes is 256 bits of randomness: a session token cannot be guessed.
const tokenBytes = 32

// newToken returns a new random session token, safe to put in a cookie.
func newToken() string {
	b := make([]byte, tokenBytes)
	_, _ = rand.Read(b) // never fails since Go 1.24
	return base64.RawURLEncoding.EncodeToString(b)
}

// hashToken returns the SHA-256 of token. Only this is stored, so a leaked
// database cannot be used to sign in. A fast hash is right here: unlike a
// password, the token is random and too long to guess.
func hashToken(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}

// newUserID returns "u_" followed by 32 random hex digits.
func newUserID() string {
	var b [16]byte
	_, _ = rand.Read(b[:])
	return "u_" + hex.EncodeToString(b[:])
}
