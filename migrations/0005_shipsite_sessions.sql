-- Platform bridge sign-in storage (lib/shipsite-auth.mjs reads and writes these
-- through CREATE TABLE IF NOT EXISTS of the same shape; this migration makes the
-- tables exist before first sign-in so no request ever self-migrates).
-- shipsite_sessions: one row per browser session, written on Google broker
-- callback. token_hash is the SHA-256 hex of the shipsite_session cookie token;
-- /api/auth/me and /api/auth/logout read and revoke by it.
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_sessions_token_hash ON shipsite_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_shipsite_sessions_user_email ON shipsite_sessions(user_email);

-- Broker identities: the Google subject (sub) resolved to this site's stable
-- user_sub, one row per Google account (lib/shipsite-auth.mjs).
CREATE TABLE IF NOT EXISTS shipsite_bridge_identities (
  sub TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  name TEXT,
  picture TEXT,
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_bridge_identities_email ON shipsite_bridge_identities(email);

-- Single-use sign-in attempts: state_hash/proof_hash of the attempt cookie,
-- returnTo destination, short TTL (lib/shipsite-auth.mjs).
CREATE TABLE IF NOT EXISTS shipsite_auth_attempts (
  state_hash TEXT PRIMARY KEY,
  proof_hash TEXT NOT NULL,
  return_to TEXT NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  used_at_ms INTEGER
);
