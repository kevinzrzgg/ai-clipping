-- Google sign-in attempts: one row per state, consumed exactly once at the
-- callback (DELETE ... RETURNING), stale rows expire after 10 minutes.
CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  return_to TEXT NOT NULL,
  created_at TEXT NOT NULL
);
