-- Platform sign-in sessions and bridge identities, written by the platform
-- auth module (lib/shipsite-auth.mjs) at Google callback time. The site's
-- fallback /api/auth/me and /api/auth/logout handlers read and revoke the
-- same rows, so sessions stay valid (and logout works) even when the module
-- itself is unbound. Column layout must stay exactly what that module
-- detects (id/token_hash/user_sub/user_email/expires_at TEXT sessions keyed
-- by id; a user_sub-keyed identity profile), or the module creates its own.
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS shipsite_sessions_token ON shipsite_sessions (token_hash);
CREATE TABLE IF NOT EXISTS shipsite_auth_identities (
  user_sub TEXT PRIMARY KEY,
  name TEXT,
  picture TEXT,
  email TEXT,
  created_at TEXT
);
