package auth

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"strings"

	"golang.org/x/crypto/argon2"
)

// Argon2id parameters: the OWASP minimum of 19 MiB, 2 passes, 1 lane.
// They are written into every hash, so they can be raised later without
// breaking the old ones.
const (
	argonMemoryKiB = 19 * 1024
	argonPasses    = 2
	argonLanes     = 1
	saltBytes      = 16
	keyBytes       = 32
)

// maxParallelHashes limits memory: each hash holds 19 MiB while it runs.
const maxParallelHashes = 4

// errBadHash means a stored hash cannot be read. It never contains the hash.
var errBadHash = errors.New("stored password hash is malformed")

// Hasher hashes and checks passwords with argon2id.
type Hasher struct {
	// slots is a buffered channel used as a semaphore (like SemaphoreSlim in C#):
	// sending takes a slot and blocks while all of them are in use.
	slots chan struct{}
}

// NewHasher returns a Hasher ready to use.
func NewHasher() *Hasher {
	return &Hasher{slots: make(chan struct{}, maxParallelHashes)}
}

// acquire takes a slot, or gives up when ctx is done. It returns a function
// that releases the slot, or ctx.Err().
func (h *Hasher) acquire(ctx context.Context) (func(), error) {
	select {
	case h.slots <- struct{}{}:
		return func() { <-h.slots }, nil
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

// Hash returns a PHC string such as $argon2id$v=19$m=19456,t=2,p=1$salt$key.
// ctx bounds the wait for a free slot.
func (h *Hasher) Hash(ctx context.Context, password string) (string, error) {
	release, err := h.acquire(ctx)
	if err != nil {
		return "", err
	}
	defer release()
	salt := make([]byte, saltBytes)
	_, _ = rand.Read(salt) // never fails since Go 1.24
	key := argon2.IDKey([]byte(password), salt, argonPasses, argonMemoryKiB, argonLanes, keyBytes)
	return fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s",
		argon2.Version, argonMemoryKiB, argonPasses, argonLanes,
		base64.RawStdEncoding.EncodeToString(salt), base64.RawStdEncoding.EncodeToString(key)), nil
}

// Verify reports whether password matches the PHC string encoded.
// The error is non-nil only when ctx is done or encoded is malformed.
func (h *Hasher) Verify(ctx context.Context, password, encoded string) (bool, error) {
	stored, err := parseHash(encoded)
	if err != nil {
		return false, err
	}
	release, err := h.acquire(ctx)
	if err != nil {
		return false, err
	}
	defer release()
	got := argon2.IDKey([]byte(password), stored.salt, stored.passes, stored.memory, stored.lanes, uint32(len(stored.key))) // #nosec G115 -- parseHash limits the length
	// Constant time: == would stop at the first different byte and leak how many matched.
	return subtle.ConstantTimeCompare(got, stored.key) == 1, nil
}

// storedHash is what a PHC string holds.
type storedHash struct {
	memory, passes uint32
	lanes          uint8
	salt, key      []byte
}

// parseHash splits a PHC string into its settings, salt and key.
// It returns errBadHash for anything that is not an argon2id hash of this version.
func parseHash(encoded string) (storedHash, error) {
	var h storedHash
	parts := strings.Split(encoded, "$")
	if len(parts) != 6 || parts[1] != "argon2id" || parts[2] != fmt.Sprintf("v=%d", argon2.Version) {
		return h, errBadHash
	}
	if _, err := fmt.Sscanf(parts[3], "m=%d,t=%d,p=%d", &h.memory, &h.passes, &h.lanes); err != nil {
		return h, errBadHash
	}
	salt, saltErr := base64.RawStdEncoding.DecodeString(parts[4])
	key, keyErr := base64.RawStdEncoding.DecodeString(parts[5])
	// argon2.IDKey panics on zero passes or lanes.
	if saltErr != nil || keyErr != nil || len(key) == 0 || len(key) > keyBytes || h.passes == 0 || h.lanes == 0 {
		return h, errBadHash
	}
	h.salt, h.key = salt, key
	return h, nil
}
