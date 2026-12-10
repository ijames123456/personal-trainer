-- Accounts and sessions. The CHECKs repeat the rules of package auth.
-- password_hash is an argon2id PHC string; token_hash is the SHA-256 of the
-- session token, so neither a password nor a usable token is in the database.
CREATE TABLE users (
    id            text COLLATE "C" PRIMARY KEY CHECK (id ~ '^u_[0-9a-f]{32}$'),
    username      text COLLATE "C" NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_.-]{3,32}$'),
    password_hash text NOT NULL,
    created_at    timestamptz NOT NULL
);

-- ON DELETE CASCADE: removing a user removes the sessions in the same statement.
CREATE TABLE sessions (
    token_hash bytea PRIMARY KEY,
    user_id    text COLLATE "C" NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);
